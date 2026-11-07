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

    /// Giới hạn an toàn cho một dãy số (6 chữ `x` = 1.000.000 số).
    static let maxWildcards = 6
    /// Tổng số tối đa toàn danh sách để extension nạp được chắc chắn.
    static let maxTotalNumbers = 1_500_000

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

    /// Mọi số mà mục này đại diện, ở dạng Int64 của chuỗi chữ số quốc tế (84xxxxxxxxx).
    /// Sinh theo thứ tự tăng dần vì mọi số cùng độ dài.
    func expand() -> [Int64] {
        let e164 = country.e164Digits(fromTyped: raw)
        var result: [Int64] = []
        result.reserveCapacity(expandedCount)
        var chars = Array(e164)
        let slots = chars.indices.filter { chars[$0] == "x" }
        func fill(_ i: Int) {
            if i == slots.count {
                if let v = Int64(String(chars)) { result.append(v) }
                return
            }
            for d in "0123456789" {
                chars[slots[i]] = d
                fill(i + 1)
            }
        }
        fill(0)
        return result
    }

    /// Một số cụ thể có khớp dãy này không (so trên dạng gõ, cùng quốc gia).
    func matches(typed: String) -> Bool {
        let t = BlockPattern.normalize(typed)
        guard t.count == raw.count else { return false }
        for (a, b) in zip(raw, t) where a != "x" && a != b { return false }
        return true
    }
}
