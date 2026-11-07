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

    /// Đọc từng số theo thứ tự, gọi `body` cho mỗi số. Dừng khi `body` trả về false.
    static func forEach(at url: URL = AppGroup.numbersURL, _ body: (Int64) -> Bool) throws {
        let data = try Data(contentsOf: url, options: .mappedIfSafe)
        let total = data.count / 8
        data.withUnsafeBytes { (buf: UnsafeRawBufferPointer) in
            for i in 0..<total {
                let v = buf.loadUnaligned(fromByteOffset: i * 8, as: Int64.self)
                if !body(Int64(littleEndian: v)) { break }
            }
        }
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
    var state: State
    var added: Int
    var total: Int
    var updatedAt: Date
    var message: String?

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
