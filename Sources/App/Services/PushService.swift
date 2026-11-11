import Foundation
import UIKit
import UserNotifications
import Combine

/// Thông báo đẩy từ máy chủ (APNs): danh sách bạn gửi được duyệt, danh sách cộng đồng mới, danh sách đang cài có
/// bản mới, và nhắc mua quanh lúc hết dùng thử. Mỗi loại bật/tắt riêng trong Cài đặt.
///
/// Một công tắc chung cho mọi loại. Nhắc mua là thông báo quảng cáo theo Guideline 4.5.4: lời mời và dòng mô tả của
/// công tắc đều ghi rõ có nhắc trước khi hết dùng thử, người dùng bật là đồng ý; tắt là tắt hết.
@MainActor
final class PushService: ObservableObject {
    static let shared = PushService()

    struct Prefs: Codable, Equatable {
        var approved = true
        var newLists = true
        var listUpdates = true
        var reminders = false

        var anyOn: Bool { approved || newLists || listUpdates || reminders }
        static func allOn(reminders: Bool) -> Prefs { Prefs(approved: true, newLists: true, listUpdates: true, reminders: reminders) }
        static let allOff = Prefs(approved: false, newLists: false, listUpdates: false, reminders: false)
    }

    @Published var prefs: Prefs { didSet { savePrefs(); Task { await sync() } } }
    @Published private(set) var token: String?
    @Published private(set) var status: UNAuthorizationStatus = .notDetermined
    /// Đã hỏi người dùng (đồng ý hay "Để sau") qua lời mời: không hiện lại.
    @Published var inviteHandled: Bool { didSet { UserDefaults.standard.set(inviteHandled, forKey: Self.inviteKey) } }

    /// Trạng thái app gửi kèm token; ChansoApp cập nhật mỗi lần đồng bộ quyền chặn.
    var trialEnd: Date?
    var purchased = false
    var countryCode = "VN"
    var installedListIDs: [String] = []

    private static let prefsKey = "chanso.push.prefs"
    private static let tokenKey = "chanso.push.token"
    private static let inviteKey = "chanso.push.inviteHandled"

    private init() {
        let d = UserDefaults.standard
        prefs = (d.data(forKey: Self.prefsKey)).flatMap { try? JSONDecoder().decode(Prefs.self, from: $0) } ?? Prefs()
        token = d.string(forKey: Self.tokenKey)
        inviteHandled = d.bool(forKey: Self.inviteKey)
    }

    private func savePrefs() {
        if let data = try? JSONEncoder().encode(prefs) { UserDefaults.standard.set(data, forKey: Self.prefsKey) }
    }

    var isAuthorized: Bool { [.authorized, .provisional, .ephemeral].contains(status) }

    func refreshStatus() async {
        status = await UNUserNotificationCenter.current().notificationSettings().authorizationStatus
        if isAuthorized { UIApplication.shared.registerForRemoteNotifications() }
    }

    /// Xin quyền thông báo (hộp thoại của iOS), rồi đăng ký APNs. `reminders`: người dùng có chọn nhận nhắc mua không.
    @discardableResult
    func enable(reminders: Bool) async -> Bool {
        inviteHandled = true
        let granted = (try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge])) ?? false
        await refreshStatus()
        if granted { prefs = .allOn(reminders: reminders) }
        return granted
    }

    /// AppDelegate gọi khi Apple cấp token.
    func didRegister(deviceToken: Data) {
        let hex = deviceToken.map { String(format: "%02x", $0) }.joined()
        token = hex
        UserDefaults.standard.set(hex, forKey: Self.tokenKey)
        Task { await sync() }
    }

    /// Gửi token và trạng thái lên máy chủ. Tắt hết các loại thì xoá máy khỏi danh sách nhận.
    func sync() async {
        guard let token, isAuthorized, !Demo.isEnabled else { return }
        let anyOn = prefs.approved || prefs.newLists || prefs.listUpdates || prefs.reminders
        if !anyOn {
            await CommunityAPI.shared.deleteDevice(token: token)
            return
        }
        #if DEBUG
        let environment = "sandbox"   // bản chạy từ Xcode ký development: APNs sandbox
        #else
        let environment = "production" // TestFlight / App Store
        #endif
        let device = CommunityAPI.Device(
            token: token, environment: environment, countryCode: countryCode,
            language: LanguageManager.current == .english ? "en" : "vi",
            trialEnd: trialEnd, purchased: purchased,
            prefs: .init(approved: prefs.approved, newLists: prefs.newLists, listUpdates: prefs.listUpdates, reminders: prefs.reminders),
            installed: installedListIDs)
        await CommunityAPI.shared.registerDevice(device)
    }

    // MARK: Bấm vào thông báo

    /// Nơi cần mở sau khi bấm thông báo; RootView xử lý rồi đặt lại nil.
    enum Target: Equatable { case list(String), paywall }
    @Published var pendingTarget: Target?

    func handle(userInfo: [AnyHashable: Any]) {
        guard let route = userInfo["route"] as? [String: Any], let type = route["type"] as? String else { return }
        switch type {
        case "list": if let id = route["id"] as? String { pendingTarget = .list(id) }
        case "paywall": pendingTarget = .paywall
        default: break
        }
    }
}

/// Nhận token APNs, thông báo ẩn (đánh thức để tạm ngưng chặn khi hết dùng thử) và lượt bấm vào thông báo.
final class AppDelegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        return true
    }

    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        Task { @MainActor in PushService.shared.didRegister(deviceToken: deviceToken) }
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {}

    /// Thông báo ẩn lúc hết dùng thử: kiểm tra mua và tạm ngưng chặn nếu cần (BlockingGate lớp 2).
    func application(_ application: UIApplication, didReceiveRemoteNotification userInfo: [AnyHashable: Any],
                     fetchCompletionHandler completionHandler: @escaping (UIBackgroundFetchResult) -> Void) {
        Task {
            await BlockingGate.backgroundCheck()
            completionHandler(.newData)
        }
    }

    /// App đang mở vẫn hiện thông báo.
    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification) async -> UNNotificationPresentationOptions {
        [.banner, .sound]
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse) async {
        let info = response.notification.request.content.userInfo
        await MainActor.run { PushService.shared.handle(userInfo: info) }
    }
}
