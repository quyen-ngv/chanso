import Foundation

/// Tệp nhị phân chứa mọi số cần chặn, đã sắp xếp tăng dần, không trùng, Int64 little-endian.
/// App ghi, extension đọc bằng memory map để không tốn bộ nhớ.
enum NumberFile {
    static func write(_ numbers: [Int64], to url: URL = AppGroup.numbersURL) throws {
        AppGroup.ensureContainer()
        var data = Data(capacity: numbers.count * 8)
        for n in numbers {
            var le = n.littleEndian
            withUnsafeBytes(of: &le) { data.append(contentsOf: $0) }
        }
        try data.write(to: url, options: .atomic)
    }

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
            let want = min(chunk, remaining * 8)
            guard let data = try handle.read(upToCount: want), !data.isEmpty else { break }
            let n = data.count / 8
            data.withUnsafeBytes { (buf: UnsafeRawBufferPointer) in
                for i in 0..<n {
                    body(Int64(littleEndian: buf.loadUnaligned(fromByteOffset: i * 8, as: Int64.self)))
                }
            }
            read += n
            remaining -= n
            if n < want / 8 { break }
        }
        return read
    }

    /// Đọc cả tệp thành mảng (dùng cho tệp vừa phải, ≤ 10 triệu số = 80 MB).
    static func readAll(at url: URL) throws -> [Int64] {
        var out: [Int64] = []
        out.reserveCapacity(count(at: url))
        try forEach(at: url) { out.append($0) }
        return out
    }

    /// So hai danh sách đã sắp xếp: trả về (cần gỡ, cần thêm) để đi từ `old` sang `new`.
    static func diff(old: [Int64], new: [Int64]) -> (remove: [Int64], add: [Int64]) {
        var remove: [Int64] = [], add: [Int64] = []
        var i = 0, j = 0
        while i < old.count || j < new.count {
            if j == new.count || (i < old.count && old[i] < new[j]) { remove.append(old[i]); i += 1 }
            else if i == old.count || new[j] < old[i] { add.append(new[j]); j += 1 }
            else { i += 1; j += 1 }
        }
        return (remove, add)
    }

    /// Gộp mọi dãy số thành một mảng đã sắp xếp, bỏ trùng.
    static func build(from patterns: [BlockPattern]) -> [Int64] {
        var all: [Int64] = []
        all.reserveCapacity(min(patterns.reduce(0) { $0 + $1.expandedCount }, BlockPattern.maxTotalNumbers))
        for p in patterns { all.append(contentsOf: p.expand()) }
        all.sort()
        var out: [Int64] = []
        out.reserveCapacity(all.count)
        var last: Int64 = -1
        for n in all where n != last {
            out.append(n)
            last = n
        }
        return out
    }
}

/// Extension ghi tiến độ vào đây, app đọc để hiện phần trăm.
struct ReloadProgress: Codable {
    enum State: String, Codable { case idle, loading, done, failed }
    /// `full`: xoá hết rồi nạp lại numbers.bin theo đợt. `delta`: chỉ gỡ delta-remove.bin và thêm delta-add.bin.
    enum Mode: String, Codable { case full, delta }
    var state: State
    var added: Int
    var total: Int
    var updatedAt: Date
    var message: String?
    /// Vị trí số tiếp theo cần nạp; extension nạp theo đợt, app gọi lại cho đến khi bằng `total`.
    var nextIndex: Int = 0
    /// Mỗi lượt nạp đầy đủ có một mã; đổi mã là bắt đầu lại từ 0.
    var generation: String = ""
    var mode: Mode = .full
    /// Chế độ delta: đã gỡ xong các số cần gỡ chưa.
    var removalsDone: Bool = false
    /// Ghi chú khi extension phải chuyển từ delta sang nạp đầy đủ (iOS không còn dữ liệu cũ).
    var fallbackReason: String?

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
