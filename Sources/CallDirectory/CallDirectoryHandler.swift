import Foundation
import CallKit

/// Extension được iOS gọi khi app yêu cầu nạp lại danh sách chặn.
/// Bộ nhớ cấp cho extension rất thấp, nên mỗi lần gọi chỉ nạp một đợt `ReloadProgress.batchSize` số
/// từ numbers.bin trong App Group; app gọi lại nhiều lần cho đến khi hết. Mọi đợt sau đợt đầu là nạp thêm (incremental).
final class CallDirectoryHandler: CXCallDirectoryProvider {

    override func beginRequest(with context: CXCallDirectoryExtensionContext) {
        context.delegate = self

        let total = NumberFile.count()
        var progress = ReloadProgress.read() ?? ReloadProgress(state: .idle, added: 0, total: total, updatedAt: Date())
        progress.total = total

        // iOS không còn trạng thái cũ (lần đầu, hoặc bị xoá) thì phải nạp lại từ đầu.
        if !context.isIncremental || progress.state == .done || progress.state == .failed || progress.nextIndex > total {
            progress.nextIndex = 0
            progress.added = 0
        }
        let start = progress.nextIndex
        if start == 0 && context.isIncremental {
            context.removeAllBlockingEntries()
        }

        // Hết dùng thử mà chưa mua: xoá mọi số đã nạp, không thêm số nào (danh sách vẫn giữ trong app).
        guard BlockingAccess.allowsBlocking() else {
            if context.isIncremental { context.removeAllBlockingEntries() }
            progress.state = .done
            progress.added = 0
            progress.nextIndex = total
            progress.message = "suspended"
            progress.updatedAt = Date()
            progress.write()
            context.completeRequest()
            return
        }

        progress.state = .loading
        progress.message = nil
        progress.updatedAt = Date()
        progress.write()

        do {
            var added = 0
            var lastWrite = Date()
            try NumberFile.forEach(from: start, limit: ReloadProgress.batchSize) { number in
                context.addBlockingEntry(withNextSequentialPhoneNumber: number)
                added += 1
                if added % 20_000 == 0, Date().timeIntervalSince(lastWrite) > 0.25 {
                    progress.added = start + added
                    progress.updatedAt = Date()
                    progress.write()
                    lastWrite = Date()
                }
            }
            let end = start + added
            progress.added = end
            progress.nextIndex = end
            progress.state = end >= total ? .done : .loading
            progress.updatedAt = Date()
            progress.write()
        } catch {
            // Chưa có tệp số (lần đầu) thì coi như danh sách rỗng, vẫn hoàn tất bình thường.
            progress.state = .done
            progress.added = 0
            progress.nextIndex = 0
            progress.updatedAt = Date()
            progress.write()
        }

        context.completeRequest()
    }
}

extension CallDirectoryHandler: CXCallDirectoryExtensionContextDelegate {
    func requestFailed(for extensionContext: CXCallDirectoryExtensionContext, withError error: Error) {
        var progress = ReloadProgress.read() ?? ReloadProgress(state: .failed, added: 0, total: 0, updatedAt: Date())
        progress.state = .failed
        progress.message = error.localizedDescription
        progress.updatedAt = Date()
        progress.write()
    }
}
