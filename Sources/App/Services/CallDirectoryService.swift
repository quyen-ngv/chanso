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
            case .timeout: return String(localized: "iPhone chưa nạp xong. Hãy kiểm tra chanso đã bật trong Cài đặt rồi thử lại.")
            }
        }
    }

    /// Yêu cầu iOS chạy extension; trong lúc đó đọc tiến độ extension ghi ra để cập nhật `progress`.
    func reload(expectedTotal: Int) async throws {
        isReloading = true
        defer { isReloading = false }
        ReloadProgress(state: .idle, added: 0, total: expectedTotal, updatedAt: Date()).write()
        progress = ReloadProgress.read()

        let poller = Task { [weak self] in
            while !Task.isCancelled {
                try? await Task.sleep(nanoseconds: 250_000_000)
                await MainActor.run { self?.progress = ReloadProgress.read() }
            }
        }
        defer { poller.cancel() }

        try await withCheckedThrowingContinuation { (cont: CheckedContinuation<Void, Error>) in
            manager.reloadExtension(withIdentifier: AppGroup.callDirectoryExtensionID) { error in
                if let error {
                    cont.resume(throwing: ReloadError.system(Self.describe(error)))
                } else {
                    cont.resume(returning: ())
                }
            }
        }
        progress = ReloadProgress.read()
        if let p = progress, p.state == .failed {
            throw ReloadError.system(p.message ?? String(localized: "Không nạp được danh sách."))
        }
        await refreshStatus()
    }

    private static func describe(_ error: Error) -> String {
        let ns = error as NSError
        if ns.domain == CXErrorDomainCallDirectoryManager,
           let code = CXErrorCodeCallDirectoryManagerError.Code(rawValue: ns.code) {
            switch code {
            case .extensionDisabled:
                return String(localized: "chanso chưa được bật trong Cài đặt → Điện thoại → Chặn cuộc gọi & Nhận dạng.")
            case .maximumEntriesExceeded:
                return String(localized: "Danh sách quá dài, iPhone không nạp hết. Hãy bỏ bớt dãy số có nhiều x.")
            case .noExtensionFound:
                return String(localized: "Không tìm thấy phần chặn cuộc gọi của chanso. Hãy cài lại app.")
            case .loadingInterrupted:
                return String(localized: "Việc nạp bị gián đoạn. Hãy thử lại.")
            case .unknown:
                return String(localized: "iPhone chưa chạy được phần chặn cuộc gọi của chanso. Hãy bật chanso trong Cài đặt rồi thử lại. (Trên máy giả lập việc này không hoạt động.)")
            default: break
            }
        }
        return error.localizedDescription
    }
}
