import Foundation
import CallKit
import Combine

/// Nói chuyện với iOS: trạng thái bật/tắt, nạp lại danh sách, mở Cài đặt.
@MainActor
final class CallDirectoryService: ObservableObject {
    enum Status { case unknown, enabled, disabled }

    @Published private(set) var status: Status = .unknown
    @Published private(set) var progress: ReloadProgress?
    @Published private(set) var isReloading = false

    private let manager = CXCallDirectoryManager.sharedInstance

    func refreshStatus() async {
        if Demo.isEnabled { status = .enabled; return }
        let result: Status = await withCheckedContinuation { cont in
            manager.getEnabledStatusForExtension(withIdentifier: AppGroup.callDirectoryExtensionID) { s, _ in
                switch s {
                case .enabled: cont.resume(returning: .enabled)
                case .disabled: cont.resume(returning: .disabled)
                default: cont.resume(returning: .unknown)
                }
            }
        }
        status = result
    }

    func openSettings() {
        manager.openSettings { _ in }
    }

    enum ReloadError: LocalizedError {
        case system(String)
        case timeout

        var errorDescription: String? {
            switch self {
            case .system(let m): return m
            case .timeout: return L("iPhone chưa nạp xong. Hãy kiểm tra Chanso đã bật trong Cài đặt rồi thử lại.")
            }
        }
    }

    /// Yêu cầu iOS chạy extension; trong lúc đó đọc tiến độ extension ghi ra để cập nhật `progress`.
    func reload(expectedTotal: Int, mode: ReloadProgress.Mode = .full) async throws {
        isReloading = true
        defer { isReloading = false }
        if Demo.isEnabled {
            // Giả lập tiến độ để chụp ảnh: dừng ở 42% khi mở thẳng màn "loading", còn lại chạy tới xong.
            let hold = Demo.route == "loading"
            var added = 0
            while added < expectedTotal {
                added = min(expectedTotal, added + max(1, expectedTotal / 25))
                progress = ReloadProgress(state: .loading, added: added, total: expectedTotal, updatedAt: Date())
                if hold, Double(added) / Double(max(1, expectedTotal)) >= 0.42 { try await Task.sleep(nanoseconds: 60_000_000_000) }
                try await Task.sleep(nanoseconds: 60_000_000)
            }
            progress = ReloadProgress(state: .done, added: expectedTotal, total: expectedTotal, updatedAt: Date())
            status = .enabled
            return
        }
        // Bắt đầu một lượt mới: extension sẽ nạp từ số 0, theo từng đợt.
        var initial = ReloadProgress(state: .idle, added: 0, total: expectedTotal, updatedAt: Date())
        initial.generation = UUID().uuidString
        initial.nextIndex = 0
        initial.mode = mode
        initial.removalsDone = false
        initial.write()
        progress = initial

        let poller = Task { [weak self] in
            while !Task.isCancelled {
                try? await Task.sleep(nanoseconds: 250_000_000)
                await MainActor.run { self?.progress = ReloadProgress.read() }
            }
        }
        defer { poller.cancel() }

        let maxRounds = expectedTotal / ReloadProgress.batchSize + 3
        for _ in 0..<maxRounds {
            try await withCheckedThrowingContinuation { (cont: CheckedContinuation<Void, Error>) in
                manager.reloadExtension(withIdentifier: AppGroup.callDirectoryExtensionID) { error in
                    if let error {
                        cont.resume(throwing: ReloadError.system(Self.describe(error)))
                    } else {
                        cont.resume(returning: ())
                    }
                }
            }
            guard let p = ReloadProgress.read() else { throw ReloadError.timeout }
            progress = p
            if p.state == .failed {
                throw ReloadError.system(p.message ?? L("Không nạp được danh sách."))
            }
            if p.state == .done { break }
        }
        guard let final = ReloadProgress.read(), final.state == .done else { throw ReloadError.timeout }
        progress = final
        await refreshStatus()
    }

    private static func describe(_ error: Error) -> String {
        let ns = error as NSError
        if ns.domain == CXErrorDomainCallDirectoryManager,
           let code = CXErrorCodeCallDirectoryManagerError.Code(rawValue: ns.code) {
            switch code {
            case .extensionDisabled:
                return L("Chanso chưa được bật trong Cài đặt → Điện thoại → Chặn cuộc gọi & Nhận dạng.")
            case .maximumEntriesExceeded:
                return L("Danh sách quá dài, iPhone không nạp hết. Hãy bỏ bớt dãy số có nhiều x.")
            case .noExtensionFound:
                return L("Không tìm thấy phần chặn cuộc gọi của Chanso. Hãy cài lại app.")
            case .loadingInterrupted:
                return L("Việc nạp bị gián đoạn. Hãy thử lại.")
            case .unknown:
                return L("iPhone chưa chạy được phần chặn cuộc gọi của Chanso. Hãy bật Chanso trong Cài đặt rồi thử lại. (Trên máy giả lập việc này không hoạt động.)")
            default: break
            }
        }
        return error.localizedDescription
    }
}
