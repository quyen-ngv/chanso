import Foundation
import CallKit

/// Extension được iOS gọi khi app yêu cầu nạp lại danh sách chặn.
/// Đọc numbers.bin trong App Group và đưa từng số vào iOS theo thứ tự tăng dần.
final class CallDirectoryHandler: CXCallDirectoryProvider {

    override func beginRequest(with context: CXCallDirectoryExtensionContext) {
        context.delegate = self

        let total = NumberFile.count()
        var progress = ReloadProgress(state: .loading, added: 0, total: total, updatedAt: Date())
        progress.write()

        // Luôn nạp lại toàn bộ: đơn giản và chắc chắn, danh sách ≤ 1,5 triệu số nạp trong vài chục giây.
        if context.isIncremental {
            context.removeAllBlockingEntries()
        }

        do {
            var added = 0
            var lastWrite = Date()
            try NumberFile.forEach { number in
                context.addBlockingEntry(withNextSequentialPhoneNumber: number)
                added += 1
                if added % 20_000 == 0, Date().timeIntervalSince(lastWrite) > 0.25 {
                    progress.added = added
                    progress.updatedAt = Date()
                    progress.write()
                    lastWrite = Date()
                }
                return true
            }
            progress.added = added
            progress.state = .done
            progress.updatedAt = Date()
            progress.write()
        } catch {
            // Chưa có tệp số (lần đầu) thì coi như danh sách rỗng, vẫn hoàn tất bình thường.
            progress.state = .done
            progress.added = 0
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
