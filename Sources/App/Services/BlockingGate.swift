import Foundation
import CallKit
import BackgroundTasks
import StoreKit
import UserNotifications

/// Hết 3 ngày dùng thử mà chưa mua thì tạm ngưng chặn số; mua (hay khôi phục) thì bật lại. Danh sách trong app vẫn giữ.
///
/// iOS không cho bỏ chặn đúng giờ: số đã nạp nằm trong iPhone tới khi extension được nạp lại, mà chỉ app yêu cầu nạp được.
/// Nên làm 3 lớp, lớp sau đỡ lớp trước:
/// 1. Mở app (hoặc quay lại app, hoặc mua xong): ghi quyền vào App Group rồi nạp lại nếu trạng thái đổi.
/// 2. Tác vụ nền BGAppRefresh từ lúc hết hạn: kiểm tra giao dịch với App Store rồi nạp lại rỗng. iOS tự chọn giờ chạy.
/// 3. Thông báo trên máy 1 ngày trước và đúng lúc hết hạn; bấm vào là mở app (lớp 1).
/// Thêm chốt: extension đọc `BlockingAccess` mỗi lần nạp, hết quyền thì không thêm số nào.
@MainActor
final class BlockingGate: ObservableObject {
    nonisolated static let refreshTaskID = "buzz.livyatan.chanso.access-check"
    nonisolated private static let suspendedKey = "chanso.blockingSuspended"
    nonisolated private static let notificationIDs = ["chanso.trial.1day", "chanso.trial.end"]

    /// Đang tạm ngưng chặn vì hết dùng thử.
    @Published private(set) var isSuspended = UserDefaults.standard.bool(forKey: BlockingGate.suspendedKey)
    private var syncing = false

    /// Lớp 1. Gọi khi app mở, quay lại app, và khi trạng thái mua đổi.
    func sync(purchased: Bool, trialEnd: Date, callDirectory: CallDirectoryService) async {
        if Demo.isEnabled || syncing { return }
        syncing = true
        defer { syncing = false }

        let access = BlockingAccess(purchased: purchased, trialEnd: trialEnd)
        access.write()
        isSuspended = UserDefaults.standard.bool(forKey: Self.suspendedKey)

        if access.isActive() {
            if purchased {
                UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: Self.notificationIDs)
            } else {
                Self.scheduleRefresh(at: trialEnd)
                await Self.scheduleTrialNotifications(trialEnd: trialEnd, askPermission: false)
            }
            // Vừa mua (hoặc được thử lại) sau khi đã tạm ngưng: nạp lại đủ số.
            if isSuspended, NumberFile.count() > 0 {
                do {
                    try await callDirectory.reload(expectedTotal: NumberFile.count())
                    setSuspended(false)
                } catch {
                    // Chanso bị tắt trong Cài đặt… thì để lần sau thử lại.
                }
            } else if isSuspended {
                setSuspended(false)
            }
        } else if !isSuspended {
            if await Self.reloadEmpty() { setSuspended(true) }
        }
    }

    private func setSuspended(_ value: Bool) {
        UserDefaults.standard.set(value, forKey: Self.suspendedKey)
        isSuspended = value
    }

    // MARK: Lớp 2: tác vụ nền

    /// Hẹn iOS chạy `backgroundCheck` sau lúc hết dùng thử.
    nonisolated static func scheduleRefresh(at date: Date) {
        let request = BGAppRefreshTaskRequest(identifier: refreshTaskID)
        request.earliestBeginDate = max(date, Date().addingTimeInterval(60))
        try? BGTaskScheduler.shared.submit(request)
    }

    /// Chạy khi iOS cho app chạy nền: hỏi App Store đã mua chưa; hết hạn mà chưa mua thì nạp lại rỗng.
    nonisolated static func backgroundCheck() async {
        guard var access = BlockingAccess.read() else { return }
        access.purchased = await hasPurchase()
        access.updatedAt = Date()
        access.write()
        if access.isActive() {
            if !access.purchased { scheduleRefresh(at: access.trialEnd) }
            return
        }
        if UserDefaults.standard.bool(forKey: suspendedKey) { return }
        if await reloadEmpty() { UserDefaults.standard.set(true, forKey: suspendedKey) }
    }

    nonisolated static func hasPurchase() async -> Bool {
        for await result in Transaction.currentEntitlements {
            if case .verified(let t) = result, t.productID == StoreService.productID, t.revocationDate == nil { return true }
        }
        return false
    }

    /// Yêu cầu iOS nạp lại extension; extension thấy hết quyền nên xoá mọi số đã nạp. true nếu iOS báo xong.
    nonisolated static func reloadEmpty() async -> Bool {
        await withCheckedContinuation { cont in
            CXCallDirectoryManager.sharedInstance.reloadExtension(withIdentifier: AppGroup.callDirectoryExtensionID) { error in
                cont.resume(returning: error == nil)
            }
        }
    }

    // MARK: Lớp 3: thông báo

    /// Hẹn 2 thông báo: 1 ngày trước và đúng lúc hết dùng thử. `askPermission` chỉ bật sau lần chặn đầu tiên,
    /// lúc người dùng hiểu vì sao app xin gửi thông báo; các lần khác chỉ hẹn nếu đã được cho phép.
    nonisolated static func scheduleTrialNotifications(trialEnd: Date, askPermission: Bool) async {
        let center = UNUserNotificationCenter.current()
        let status = await center.notificationSettings().authorizationStatus
        switch status {
        case .authorized, .provisional, .ephemeral: break
        case .notDetermined:
            guard askPermission, (try? await center.requestAuthorization(options: [.alert, .sound])) == true else { return }
        default: return
        }
        center.removePendingNotificationRequests(withIdentifiers: notificationIDs)
        let items: [(String, Date, String, String)] = [
            (notificationIDs[0], trialEnd.addingTimeInterval(-86_400),
             L("Còn 1 ngày dùng thử"), L("Mua Chanso để tiếp tục chặn số làm phiền sau khi hết dùng thử.")),
            (notificationIDs[1], trialEnd,
             L("Hết 3 ngày dùng thử"), L("Chặn số sẽ tạm ngưng. Mở Chanso để mua và chặn tiếp, danh sách của bạn vẫn được giữ.")),
        ]
        for (id, date, title, body) in items where date > Date() {
            let content = UNMutableNotificationContent()
            content.title = title
            content.body = body
            content.sound = .default
            let comps = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute, .second], from: date)
            let request = UNNotificationRequest(identifier: id, content: content,
                                                trigger: UNCalendarNotificationTrigger(dateMatching: comps, repeats: false))
            try? await center.add(request)
        }
    }
}
