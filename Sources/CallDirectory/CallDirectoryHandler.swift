import Foundation
import CallKit

/// Extension được iOS gọi khi app yêu cầu nạp lại danh sách chặn.
/// Hai chế độ, do app ghi trong progress.json:
/// - `full`: xoá hết rồi nạp numbers.bin theo đợt `ReloadProgress.batchSize` số (bộ nhớ extension rất thấp).
/// - `delta`: chỉ gỡ các số trong delta-remove.bin rồi thêm delta-add.bin theo đợt, không đụng phần còn lại.
/// Nếu iOS không còn trạng thái cũ (isIncremental == false) thì luôn nạp đầy đủ.
final class CallDirectoryHandler: CXCallDirectoryProvider {

    override func beginRequest(with context: CXCallDirectoryExtensionContext) {
        context.delegate = self
        var progress = ReloadProgress.read() ?? ReloadProgress(state: .idle, added: 0, total: 0, updatedAt: Date())

        if progress.mode == .delta && context.isIncremental {
            runDelta(context, &progress)
        } else {
            if progress.mode == .delta {
                // iOS mất trạng thái cũ: chuyển sang nạp đầy đủ từ đầu.
                progress.fallbackReason = "iOS isIncremental=false"
                progress.mode = .full
                progress.nextIndex = 0
                progress.added = 0
                progress.total = NumberFile.count()
            }
            runFull(context, &progress)
        }
        context.completeRequest()
    }

    private func runFull(_ context: CXCallDirectoryExtensionContext, _ progress: inout ReloadProgress) {
        let total = NumberFile.count()
        progress.total = total
        if !context.isIncremental || progress.state == .done || progress.state == .failed || progress.nextIndex > total {
            progress.nextIndex = 0
            progress.added = 0
        }
        let start = progress.nextIndex
        if start == 0 && context.isIncremental {
            context.removeAllBlockingEntries()
        }
        progress.state = .loading
        progress.updatedAt = Date()
        progress.write()
        do {
            let added = try addBatch(context, from: AppGroup.numbersURL, start: start, progress: &progress, base: 0)
            let end = start + added
            progress.added = end
            progress.nextIndex = end
            progress.state = end >= total ? .done : .loading
        } catch {
            progress.state = .done
            progress.added = 0
            progress.nextIndex = 0
        }
        progress.updatedAt = Date()
        progress.write()
    }

    private func runDelta(_ context: CXCallDirectoryExtensionContext, _ progress: inout ReloadProgress) {
        let removeCount = NumberFile.count(at: AppGroup.deltaRemoveURL)
        let addCount = NumberFile.count(at: AppGroup.deltaAddURL)
        progress.total = removeCount + addCount
        progress.state = .loading
        progress.updatedAt = Date()
        progress.write()
        if !progress.removalsDone {
            // Gỡ theo thứ tự tăng dần, như yêu cầu của CallKit.
            try? NumberFile.forEach(at: AppGroup.deltaRemoveURL) { number in
                context.removeBlockingEntry(withPhoneNumber: number)
            }
            progress.removalsDone = true
            progress.added = removeCount
            progress.nextIndex = 0
            progress.write()
        }
        let start = progress.nextIndex
        let added = (try? addBatch(context, from: AppGroup.deltaAddURL, start: start, progress: &progress, base: removeCount)) ?? 0
        let end = start + added
        progress.nextIndex = end
        progress.added = removeCount + end
        progress.state = end >= addCount ? .done : .loading
        progress.updatedAt = Date()
        progress.write()
    }

    /// Thêm tối đa một đợt số từ `url` kể từ vị trí `start`; trả về số đã thêm. `base` cộng vào `added` khi ghi tiến độ.
    private func addBatch(_ context: CXCallDirectoryExtensionContext, from url: URL, start: Int, progress: inout ReloadProgress, base: Int) throws -> Int {
        var added = 0
        var lastWrite = Date()
        var snapshot = progress
        try NumberFile.forEach(at: url, from: start, limit: ReloadProgress.batchSize) { number in
            context.addBlockingEntry(withNextSequentialPhoneNumber: number)
            added += 1
            if added % 20_000 == 0, Date().timeIntervalSince(lastWrite) > 0.25 {
                snapshot.added = base + start + added
                snapshot.updatedAt = Date()
                snapshot.write()
                lastWrite = Date()
            }
        }
        return added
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
