import Foundation

/// Tệp nhị phân chứa mọi số cần chặn, đã sắp xếp tăng dần, không trùng, Int64 little-endian.
/// App ghi, extension đọc bằng memory map để không tốn bộ nhớ.
enum NumberFile {
    static func count(at url: URL = AppGroup.numbersURL) -> Int {
        let size = (try? FileManager.default.attributesOfItem(atPath: url.path)[.size] as? Int) ?? 0
        return size / 8
    }

    /// Đọc các số từ vị trí `from` (chỉ số), tối đa `limit` số, theo khối nhỏ để extension không tốn bộ nhớ.
    /// Gọi `body` cho mỗi số; trả về số lượng đã đọc.
    @discardableResult
    static func forEach(at url: URL = AppGroup.numbersURL, from start: Int = 0, limit: Int = Int.max, _ body: (Int64) -> Void) throws -> Int {
        let handle = try FileHandle(forReadingFrom: url)
        defer { try? handle.close() }
        try handle.seek(toOffset: UInt64(start) * 8)
        let chunk = 16_384 * 8
        var remaining = limit
        var read = 0
        while remaining > 0 {
            let want = min(chunk / 8, remaining) * 8   // không nhân remaining trước: limit mặc định là Int.max
            // Data đọc từ FileHandle được autorelease; xả mỗi khối để đọc cả tệp lớn không phình bộ nhớ.
            let n: Int = try autoreleasepool {
                guard let data = try handle.read(upToCount: want), !data.isEmpty else { return 0 }
                let n = data.count / 8
                data.withUnsafeBytes { (buf: UnsafeRawBufferPointer) in
                    for i in 0..<n {
                        body(Int64(littleEndian: buf.loadUnaligned(fromByteOffset: i * 8, as: Int64.self)))
                    }
                }
                return n
            }
            if n == 0 { break }
            read += n
            remaining -= n
            if n < want / 8 { break }
        }
        return read
    }

    // MARK: Ghi kiểu luồng

    /// Không đủ dung lượng trống để ghi tệp số.
    struct NotEnoughSpace: Error {
        var needed: Int64
        var available: Int64
    }

    /// Phần dư ngoài tệp số: tệp tạm, store.json, progress.json và chỗ cho iOS (32 MB).
    static let spaceMargin: Int64 = 32 * 1024 * 1024

    /// Số byte cần trống để ghi `upperBound` số (cận trên, chưa bỏ trùng). Tệp mới ghi ra tệp tạm
    /// trong khi tệp cũ vẫn còn, nên cần đủ chỗ cho cả tệp mới.
    static func bytesNeeded(forUpperBound upperBound: Int) -> Int64 {
        Int64(upperBound) * 8 + spaceMargin
    }

    /// Dung lượng trống của ổ chứa App Group (gồm phần iOS có thể dọn được). nil nếu không đọc được.
    static func availableCapacity(at url: URL = AppGroup.containerURL) -> Int64? {
        try? FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
        let values = try? url.resourceValues(forKeys: [.volumeAvailableCapacityForImportantUsageKey])
        return values?.volumeAvailableCapacityForImportantUsage
    }

    /// Ném `NotEnoughSpace` nếu chắc chắn không đủ chỗ cho `upperBound` số. Không đọc được dung lượng thì cho qua.
    static func checkSpace(forUpperBound upperBound: Int, available: Int64? = availableCapacity()) throws {
        guard let available else { return }
        let needed = bytesNeeded(forUpperBound: upperBound)
        if needed > available { throw NotEnoughSpace(needed: needed, available: available) }
    }

    /// Gộp mọi dãy số thành tệp đã sắp xếp, bỏ trùng, không giữ cả danh sách trong bộ nhớ.
    ///
    /// Mỗi dãy tự sinh số tăng dần (`BlockPattern.expansion()`), nên đây là phép trộn k đường:
    /// một min-heap giữ số nhỏ nhất kế tiếp của mỗi dãy; lấy đỉnh, bỏ nếu trùng số vừa ghi, rồi đưa
    /// số kế tiếp của dãy đó vào heap. Kết quả ghi theo khối `chunkCount` số qua FileHandle vào tệp tạm,
    /// xong thì đổi tên đè lên `url` (nguyên tử). Bộ nhớ đỉnh ≈ khối ghi (4 MB) + mỗi dãy vài chục byte.
    /// Trả về số lượng số đã ghi.
    @discardableResult
    static func build(from patterns: [BlockPattern], to url: URL = AppGroup.numbersURL,
                      chunkCount: Int = 512 * 1024) throws -> Int {
        let directory = url.deletingLastPathComponent()
        let upperBound = patterns.reduce(0) { $0 + $1.expandedCount }
        try checkSpace(forUpperBound: upperBound, available: availableCapacity(at: directory))

        // Heap: mảng giá trị đầu và chỉ số dãy, so theo giá trị.
        var iterators = patterns.map { $0.expansion() }
        var heapValue: [Int64] = []
        var heapSource: [Int] = []
        heapValue.reserveCapacity(iterators.count)
        heapSource.reserveCapacity(iterators.count)
        for i in iterators.indices {
            if let v = iterators[i].next() { heapValue.append(v); heapSource.append(i) }
        }
        func siftDown(_ start: Int) {
            var i = start
            let n = heapValue.count
            while true {
                let l = 2 * i + 1
                if l >= n { return }
                let r = l + 1
                let c = (r < n && heapValue[r] < heapValue[l]) ? r : l
                if heapValue[c] >= heapValue[i] { return }
                heapValue.swapAt(i, c)
                heapSource.swapAt(i, c)
                i = c
            }
        }
        if heapValue.count > 1 {
            for i in stride(from: heapValue.count / 2 - 1, through: 0, by: -1) { siftDown(i) }
        }

        let tmpURL = directory.appendingPathComponent(url.lastPathComponent + ".tmp")
        try? FileManager.default.removeItem(at: tmpURL)
        guard FileManager.default.createFile(atPath: tmpURL.path, contents: nil) else {
            throw CocoaError(.fileWriteUnknown)
        }
        var committed = false
        defer { if !committed { try? FileManager.default.removeItem(at: tmpURL) } }
        let handle = try FileHandle(forWritingTo: tmpURL)

        let buffer = UnsafeMutableBufferPointer<Int64>.allocate(capacity: max(1, chunkCount))
        defer { buffer.deallocate() }
        var filled = 0
        var written = 0
        var last: Int64 = -1
        func flush() throws {
            guard filled > 0 else { return }
            try autoreleasepool {
                try handle.write(contentsOf: Data(bytes: buffer.baseAddress!, count: filled * 8))
            }
            filled = 0
        }

        do {
            while !heapValue.isEmpty {
                let v = heapValue[0]
                let src = heapSource[0]
                if v != last {
                    buffer[filled] = v.littleEndian
                    filled += 1
                    written += 1
                    last = v
                    if filled == buffer.count { try flush() }
                }
                if let next = iterators[src].next() {
                    heapValue[0] = next
                } else {
                    let end = heapValue.count - 1
                    heapValue.swapAt(0, end); heapSource.swapAt(0, end)
                    heapValue.removeLast(); heapSource.removeLast()
                }
                siftDown(0)
            }
            try flush()
            try handle.synchronize()
            try handle.close()
        } catch {
            try? handle.close()
            let ns = error as NSError
            let outOfSpace = (ns.domain == NSCocoaErrorDomain && ns.code == NSFileWriteOutOfSpaceError)
                || (ns.domain == NSPOSIXErrorDomain && ns.code == Int(ENOSPC))
            if outOfSpace, let available = availableCapacity(at: directory) {
                throw NotEnoughSpace(needed: bytesNeeded(forUpperBound: upperBound), available: available)
            }
            throw error
        }

        // rename() thay tệp cũ bằng tệp mới trong một bước, extension không bao giờ đọc tệp dở dang.
        if rename(tmpURL.path, url.path) != 0 {
            throw POSIXError(POSIXErrorCode(rawValue: errno) ?? .EIO)
        }
        committed = true
        return written
    }
}

/// Extension ghi tiến độ vào đây, app đọc để hiện phần trăm.
struct ReloadProgress: Codable {
    enum State: String, Codable { case idle, loading, done, failed }
    var state: State
    var added: Int
    var total: Int
    var updatedAt: Date
    var message: String?
    /// Vị trí số tiếp theo cần nạp; extension nạp theo đợt, app gọi lại cho đến khi bằng `total`.
    var nextIndex: Int = 0
    /// Mỗi lượt nạp đầy đủ có một mã; đổi mã là bắt đầu lại từ 0.
    var generation: String = ""

    /// Số lượng tối đa mỗi lần iOS gọi extension, để không vượt bộ nhớ rất thấp của extension.
    static let batchSize = 300_000

    var fraction: Double {
        guard total > 0 else { return state == .done ? 1 : 0 }
        return min(1, Double(added) / Double(total))
    }

    static func read() -> ReloadProgress? {
        guard let data = try? Data(contentsOf: AppGroup.progressURL) else { return nil }
        return try? JSONDecoder.chanso.decode(ReloadProgress.self, from: data)
    }

    func write() {
        AppGroup.ensureContainer()
        if let data = try? JSONEncoder.chanso.encode(self) {
            try? data.write(to: AppGroup.progressURL, options: .atomic)
        }
    }
}
