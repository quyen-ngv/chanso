import Foundation

/// Một mục trong danh sách chặn: một số cụ thể hoặc một dãy số có `x` là chữ số bất kỳ.
/// `raw` chỉ gồm chữ số và `x`, không có khoảng trắng, đúng như người dùng gõ (kể cả số 0 đầu).
struct BlockPattern: Identifiable, Codable, Hashable {
    enum Source: Codable, Hashable {
        case manual
        case suggestion
        case community(listID: String)
    }

    var id: UUID
    var raw: String
    var countryCode: String
    var source: Source
    var createdAt: Date

    init(id: UUID = UUID(), raw: String, countryCode: String, source: Source = .manual, createdAt: Date = Date()) {
        self.id = id
        self.raw = BlockPattern.normalize(raw)
        self.countryCode = countryCode
        self.source = source
        self.createdAt = createdAt
    }

    var isPattern: Bool { raw.contains("x") }
    var wildcardCount: Int { raw.filter { $0 == "x" }.count }

    /// Số lượng số cụ thể mà mục này đại diện.
    var expandedCount: Int {
        var n = 1
        for _ in 0..<wildcardCount { n *= 10 }
        return n
    }

    /// Giới hạn an toàn cho một dãy số (7 chữ `x` = 10.000.000 số).
    static let maxWildcards = 7
    /// Tổng số tối đa toàn danh sách (cận trên, chưa bỏ trùng). Đo thực tế trên iPhone 12 Pro Max, iOS 27.2:
    /// 10 triệu số nạp xong sau 82 giây. Mức 100 triệu CHƯA đo thời gian nạp thực tế.
    /// numbers.bin được ghi kiểu luồng (NumberFile.build) nên app không giữ cả danh sách trong bộ nhớ;
    /// mỗi số tốn 8 byte trên đĩa (100 triệu số ≈ 800 MB), có kiểm tra dung lượng trống trước khi lưu.
    static let maxTotalNumbers = 100_000_000

    var country: Country { Country.byCode(countryCode) ?? .vietnam }

    /// Dạng hiển thị, ví dụ "0241 234 xxx".
    var display: String { country.format(raw) }

    /// Phần số đầu đã tách nhóm, ví dụ "0241 234" của "0241 234 xxx".
    var displayPrefix: String {
        display.replacingOccurrences(of: "x", with: "").trimmingCharacters(in: .whitespaces)
    }

    /// Bỏ khoảng trắng, dấu chấm, gạch; đổi X/*/# thành x; bỏ dấu + và mã nước nếu người dùng gõ dạng quốc tế.
    static func normalize(_ input: String) -> String {
        var s = input.lowercased()
            .replacingOccurrences(of: " ", with: "")
            .replacingOccurrences(of: ".", with: "")
            .replacingOccurrences(of: "-", with: "")
            .replacingOccurrences(of: "*", with: "x")
            .replacingOccurrences(of: "#", with: "x")
            .replacingOccurrences(of: "?", with: "x")
        s = String(s.filter { $0.isNumber || $0 == "x" || $0 == "+" })
        if s.hasPrefix("+") { s.removeFirst() }
        return s
    }

    enum ValidationError: Error, Equatable {
        case empty
        case badCharacters
        case tooManyWildcards
        case badLength(allowed: ClosedRange<Int>)
    }

    /// Kiểm tra mục theo quốc gia. Trả về lỗi đầu tiên gặp.
    static func validate(_ raw: String, country: Country) -> ValidationError? {
        let s = normalize(raw)
        if s.isEmpty { return .empty }
        if !s.allSatisfy({ $0.isNumber || $0 == "x" }) { return .badCharacters }
        if s.filter({ $0 == "x" }).count > maxWildcards { return .tooManyWildcards }
        if !country.typedLengths.contains(s.count) { return .badLength(allowed: country.typedLengths) }
        return nil
    }

    /// Mọi số mà mục này đại diện, ở dạng Int64 của chuỗi chữ số quốc tế (84xxxxxxxxx), tăng dần.
    /// Tạo cả mảng trong bộ nhớ (8 byte mỗi số): chỉ dùng cho dãy nhỏ; ghi tệp thì dùng `expansion()`.
    func expand() -> [Int64] {
        var result: [Int64] = []
        result.reserveCapacity(expandedCount)
        var it = expansion()
        while let v = it.next() { result.append(v) }
        return result
    }

    /// Duyệt mọi số mà mục này đại diện theo thứ tự tăng dần, tính bằng số học, không tạo mảng.
    func expansion() -> Expansion {
        let digits = Array(country.e164Digits(fromTyped: raw))
        var base: Int64 = 0
        var places: [Int64] = []          // giá trị hàng của từng chữ x, trái sang phải
        for ch in digits {
            base = base * 10 + Int64(ch.wholeNumberValue ?? 0)
            for i in places.indices { places[i] *= 10 }
            if ch == "x" { places.append(1) }
        }
        return Expansion(base: base, places: places)
    }

    /// Bộ đếm kiểu đồng hồ cơ: chữ x bên phải nhất tăng trước, nhớ sang trái, nên giá trị tăng dần.
    struct Expansion: IteratorProtocol, Sequence {
        private var value: Int64
        private let places: [Int64]
        private var odometer: [Int8]
        private var finished = false

        init(base: Int64, places: [Int64]) {
            self.value = base
            self.places = places
            self.odometer = [Int8](repeating: 0, count: places.count)
        }

        mutating func next() -> Int64? {
            if finished { return nil }
            let current = value
            // Tăng sang giá trị kế tiếp.
            var j = places.count - 1
            while true {
                if j < 0 { finished = true; break }
                if odometer[j] < 9 {
                    odometer[j] += 1
                    value += places[j]
                    break
                }
                odometer[j] = 0
                value -= 9 * places[j]
                j -= 1
            }
            return current
        }
    }

    /// Một số cụ thể có khớp dãy này không (so trên dạng gõ, cùng quốc gia).
    func matches(typed: String) -> Bool {
        let t = BlockPattern.normalize(typed)
        guard t.count == raw.count else { return false }
        for (a, b) in zip(raw, t) where a != "x" && a != b { return false }
        return true
    }
}
