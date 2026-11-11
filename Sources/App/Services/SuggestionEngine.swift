import Foundation

/// Một gợi ý chặn để người dùng duyệt.
struct Suggestion: Identifiable, Hashable {
    enum Kind { case exact, prefix, shape }
    var id: String { raw }
    var raw: String          // số hoặc dãy số (có x)
    var kind: Kind
    var totalCalls: Int
    var members: [String]    // các số cụ thể tạo nên gợi ý

    func display(country: Country) -> String { country.format(raw) }
    var wildcardCount: Int { raw.filter { $0 == "x" }.count }
}

/// Tìm dãy số chung cho các số làm phiền đọc từ ảnh.
///
/// Hai dạng dãy số được xét:
/// - Cùng đầu, khác đuôi: `0241234xxx`.
/// - Cùng đầu ngắn và cùng một khúc giữa, khác phần còn lại: `02xx889xxxx`
///   (các tổng đài đổi đầu vùng nhưng giữ khúc giữa, ví dụ 0273 889…, 0262 889…).
/// Khúc giữa phải dài từ 3 chữ số để không gom nhầm số người quen.
enum SuggestionEngine {
    /// Ngưỡng lặp: từ 2 lần trở lên.
    static let threshold = 2
    /// Dạng cùng đầu chỉ cho tối đa 4 chữ x ở đuôi, tránh chặn cả đầu số nhà mạng.
    static let maxTailOnly = 4
    static let minPrefix = 2
    static let minMiddle = 3

    /// Một khuôn: vị trí nào giữ nguyên, vị trí nào là x.
    struct Shape {
        var fixed: [Bool]
        var wildcards: Int
        var hasGap: Bool

        func key(_ s: [Character]) -> String {
            String(zip(s, fixed).map { $1 ? $0 : "x" })
        }
    }

    /// Số thành viên tối thiểu: dãy càng rộng càng cần nhiều số làm bằng chứng.
    /// Dạng có khúc giữa luôn cần 3 số: 2 số trùng 3 chữ số giữa là chuyện ngẫu nhiên thường gặp.
    static func minMembers(_ shape: Shape) -> Int { shape.hasGap || shape.wildcards > 3 ? 3 : 2 }

    /// Gợi ý giữ tối đa 6 chữ x như trước khi người dùng được gõ 7 x: dãy 10 triệu số từ vài số trong ảnh là quá rộng.
    static let maxSuggestedWildcards = 6

    static func shapes(length L: Int) -> [Shape] {
        var out: [Shape] = []
        // Cùng đầu, x ở đuôi.
        for t in 1...maxTailOnly where L - t >= minPrefix {
            out.append(Shape(fixed: (0..<L).map { $0 < L - t }, wildcards: t, hasGap: false))
        }
        // Đầu p, x g chữ, khúc giữa m chữ, x t chữ ở đuôi.
        for p in minPrefix..<L {
            for g in 1..<L {
                for m in minMiddle..<L {
                    let t = L - p - g - m
                    guard t >= 0, g + t <= maxSuggestedWildcards else { continue }
                    let fixed = (0..<L).map { i in i < p || (i >= p + g && i < p + g + m) }
                    out.append(Shape(fixed: fixed, wildcards: g + t, hasGap: true))
                }
            }
        }
        return out
    }

    struct Candidate {
        var raw: String
        var shape: Shape
        var members: [OCRNumber]
    }

    static func suggest(from numbers: [OCRNumber], country: Country, isBlocked: (String) -> Bool) -> [Suggestion] {
        let fresh = numbers.filter { !isBlocked($0.typed) }
        var result: [Suggestion] = []
        var covered = Set<String>()

        // Tham lam: mỗi vòng chọn dãy gom được nhiều số nhất, hoà thì chọn dãy hẹp hơn.
        let byLength = Dictionary(grouping: fresh, by: { $0.typed.count })
        for (length, group) in byLength {
            // Độ dài không hợp lệ với quốc gia thì không gom được dãy nào.
            guard BlockPattern.validate(String(repeating: "0", count: length), country: country) == nil else { continue }
            let shapes = shapes(length: length)
            while true {
                let remaining = group.filter { !covered.contains($0.typed) }
                guard remaining.count >= 2 else { break }
                var best: Candidate?
                for shape in shapes {
                    var buckets: [String: [OCRNumber]] = [:]
                    for n in remaining { buckets[shape.key(Array(n.typed)), default: []].append(n) }
                    for (raw, members) in buckets where members.count >= minMembers(shape) {
                        let c = Candidate(raw: raw, shape: shape, members: members)
                        if best == nil || better(c, than: best!) { best = c }
                    }
                }
                guard let pick = best else { break }
                let calls = pick.members.reduce(0) { $0 + $1.count }
                result.append(Suggestion(raw: pick.raw, kind: pick.shape.hasGap ? .shape : .prefix,
                                         totalCalls: calls, members: pick.members.map(\.typed).sorted()))
                pick.members.forEach { covered.insert($0.typed) }
            }
        }

        // Cùng một số gọi từ 2 lần.
        for n in fresh where n.count >= threshold && !covered.contains(n.typed) {
            result.append(Suggestion(raw: n.typed, kind: .exact, totalCalls: n.count, members: [n.typed]))
        }

        return result.sorted { $0.totalCalls != $1.totalCalls ? $0.totalCalls > $1.totalCalls : $0.raw < $1.raw }
    }

    private static func better(_ a: Candidate, than b: Candidate) -> Bool {
        if a.members.count != b.members.count { return a.members.count > b.members.count }
        if a.shape.wildcards != b.shape.wildcards { return a.shape.wildcards < b.shape.wildcards }
        if a.shape.hasGap != b.shape.hasGap { return !a.shape.hasGap }
        return a.raw < b.raw
    }
}
