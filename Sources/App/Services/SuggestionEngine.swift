import Foundation

/// Một gợi ý chặn để người dùng duyệt.
struct Suggestion: Identifiable, Hashable {
    enum Kind { case exact, prefix }
    var id: String { raw }
    var raw: String          // số hoặc dãy số (có x)
    var kind: Kind
    var totalCalls: Int
    var members: [String]    // các số cụ thể tạo nên gợi ý

    func display(country: Country) -> String { country.format(raw) }
}

enum SuggestionEngine {
    /// Ngưỡng lặp: từ 2 lần trở lên.
    static let threshold = 2

    static func suggest(from numbers: [OCRNumber], country: Country, isBlocked: (String) -> Bool) -> [Suggestion] {
        let fresh = numbers.filter { !isBlocked($0.typed) }
        var result: [Suggestion] = []
        var covered = Set<String>()

        // 1. Nhiều số khác nhau cùng đầu: dài nhất trước (đuôi xxx), rồi xxxx.
        for tail in [3, 4] {
            var groups: [String: [OCRNumber]] = [:]
            for n in fresh where n.typed.count > tail + 3 && !covered.contains(n.typed) {
                let prefix = String(n.typed.prefix(n.typed.count - tail))
                groups[prefix, default: []].append(n)
            }
            let minMembers = tail == 3 ? 2 : 3
            for (prefix, members) in groups where members.count >= minMembers {
                let raw = prefix + String(repeating: "x", count: tail)
                guard BlockPattern.validate(raw, country: country) == nil else { continue }
                let calls = members.reduce(0) { $0 + $1.count }
                result.append(Suggestion(raw: raw, kind: .prefix, totalCalls: calls, members: members.map(\.typed).sorted()))
                members.forEach { covered.insert($0.typed) }
            }
        }

        // 2. Cùng một số gọi từ 2 lần.
        for n in fresh where n.count >= threshold && !covered.contains(n.typed) {
            result.append(Suggestion(raw: n.typed, kind: .exact, totalCalls: n.count, members: [n.typed]))
        }

        return result.sorted { $0.totalCalls != $1.totalCalls ? $0.totalCalls > $1.totalCalls : $0.raw < $1.raw }
    }
}
