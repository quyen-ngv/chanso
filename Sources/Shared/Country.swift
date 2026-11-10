import Foundation

/// Cấu hình số điện thoại theo quốc gia.
/// `trunkPrefix` là số đầu bị bỏ khi đổi sang dạng quốc tế (Việt Nam: 0).
/// `typedLengths` là độ dài hợp lệ của số như người dùng gõ (kể cả số đầu 0).
struct Country: Identifiable, Codable, Equatable, Hashable {
    var code: String          // ISO 3166-1 alpha-2, ví dụ "VN"
    var dialCode: String      // mã nước, ví dụ "84"
    var trunkPrefix: String?  // "0" hoặc nil
    var typedLengths: ClosedRange<Int>
    var grouping: [Int]       // cách tách nhóm khi hiển thị số 10 chữ số

    var id: String { code }

    /// Ngôn ngữ để hiện tên nước. App đặt lại khi đổi ngôn ngữ giữa chừng, vì `Locale.current`
    /// vẫn giữ ngôn ngữ lúc mở app. Extension chặn cuộc gọi không hiện tên nên để mặc định.
    nonisolated(unsafe) static var displayLocale: Locale = .current

    var localizedName: String {
        Self.displayLocale.localizedString(forRegionCode: code) ?? code
    }

    static let vietnam = Country(code: "VN", dialCode: "84", trunkPrefix: "0", typedLengths: 8...11, grouping: [4, 3, 3])

    /// Mọi quốc gia có mã điện thoại: các nước có cấu hình riêng trước, còn lại dùng cấu hình chung.
    static let all: [Country] = {
        var result = detailed
        let known = Set(detailed.map(\.code))
        for (code, dial) in DialCodes.table where !known.contains(code) {
            result.append(Country(code: code, dialCode: dial, trunkPrefix: DialCodes.trunkPrefix(for: code),
                                  typedLengths: 6...15, grouping: []))
        }
        return result
    }()

    /// Sắp theo tên một lần cho mỗi ngôn ngữ: sắp ~240 nước theo tên địa phương tốn thời gian, không nên làm lại mỗi lần vẽ.
    nonisolated(unsafe) private static var sortedCache: (locale: String, list: [Country])?

    private static var sortedByName: [Country] {
        let id = displayLocale.identifier
        if let cache = sortedCache, cache.locale == id { return cache.list }
        let named = all.map { ($0, $0.localizedName) }
        let list = named.sorted { $0.1.compare($1.1, options: .caseInsensitive, locale: displayLocale) == .orderedAscending }.map(\.0)
        sortedCache = (id, list)
        return list
    }

    /// Việt Nam luôn đứng đầu (phần lớn người dùng ở VN), rồi tới nước đang chọn nếu khác VN.
    static func sorted(first: String) -> [Country] {
        let pinned = [vietnam.code] + (first == vietnam.code ? [] : [first])
        let rest = sortedByName.filter { !pinned.contains($0.code) }
        return pinned.compactMap { byCode($0) } + rest
    }

    static let detailed: [Country] = [
        vietnam,
        Country(code: "US", dialCode: "1", trunkPrefix: nil, typedLengths: 10...10, grouping: [3, 3, 4]),
        Country(code: "CA", dialCode: "1", trunkPrefix: nil, typedLengths: 10...10, grouping: [3, 3, 4]),
        Country(code: "GB", dialCode: "44", trunkPrefix: "0", typedLengths: 10...11, grouping: [5, 3, 3]),
        Country(code: "AU", dialCode: "61", trunkPrefix: "0", typedLengths: 10...10, grouping: [4, 3, 3]),
        Country(code: "DE", dialCode: "49", trunkPrefix: "0", typedLengths: 10...12, grouping: [4, 3, 4]),
        Country(code: "FR", dialCode: "33", trunkPrefix: "0", typedLengths: 10...10, grouping: [2, 2, 2, 2, 2]),
        Country(code: "JP", dialCode: "81", trunkPrefix: "0", typedLengths: 10...11, grouping: [3, 4, 4]),
        Country(code: "KR", dialCode: "82", trunkPrefix: "0", typedLengths: 10...11, grouping: [3, 4, 4]),
        Country(code: "TH", dialCode: "66", trunkPrefix: "0", typedLengths: 9...10, grouping: [3, 3, 4]),
        Country(code: "ID", dialCode: "62", trunkPrefix: "0", typedLengths: 10...13, grouping: [4, 4, 4]),
        Country(code: "PH", dialCode: "63", trunkPrefix: "0", typedLengths: 10...11, grouping: [4, 3, 4]),
        Country(code: "MY", dialCode: "60", trunkPrefix: "0", typedLengths: 9...11, grouping: [3, 4, 4]),
        Country(code: "SG", dialCode: "65", trunkPrefix: nil, typedLengths: 8...8, grouping: [4, 4]),
        Country(code: "IN", dialCode: "91", trunkPrefix: "0", typedLengths: 10...11, grouping: [5, 5]),
        Country(code: "TW", dialCode: "886", trunkPrefix: "0", typedLengths: 9...10, grouping: [4, 3, 3]),
        Country(code: "CN", dialCode: "86", trunkPrefix: "0", typedLengths: 11...12, grouping: [3, 4, 4]),
    ]

    static func byCode(_ code: String) -> Country? {
        all.first { $0.code == code.uppercased() }
    }

    /// Quốc gia theo vùng của iPhone, mặc định Việt Nam.
    static func forCurrentRegion() -> Country {
        let region = Locale.current.region?.identifier ?? "VN"
        return byCode(region) ?? vietnam
    }

    /// Đổi số người dùng gõ (chỉ chữ số) sang chuỗi chữ số quốc tế không dấu +, ví dụ "0938123456" -> "84938123456".
    func e164Digits(fromTyped typed: String) -> String {
        var national = typed
        if let trunk = trunkPrefix, national.hasPrefix(trunk), national.count > trunk.count {
            national.removeFirst(trunk.count)
        }
        return dialCode + national
    }

    /// Ngược lại: từ chuỗi quốc tế về dạng người dùng quen nhìn.
    func typedDigits(fromE164 digits: String) -> String {
        guard digits.hasPrefix(dialCode) else { return digits }
        let national = String(digits.dropFirst(dialCode.count))
        if let trunk = trunkPrefix { return trunk + national }
        return national
    }

    /// Tách nhóm để hiển thị, ví dụ "0241234xxx" -> "0241 234 xxx".
    func format(_ typed: String) -> String {
        let chars = Array(typed)
        var groups = grouping
        let total = groups.reduce(0, +)
        if groups.isEmpty || chars.count != total {
            // Số không đúng độ dài chuẩn: nhóm 4 đầu rồi 3-3-... từ trái sang.
            groups = []
            var remaining = chars.count
            if remaining > 7 { groups.append(4); remaining -= 4 }
            while remaining > 0 {
                let g = min(remaining == 4 ? 4 : 3, remaining)
                groups.append(g)
                remaining -= g
            }
        }
        var out: [String] = []
        var index = 0
        for g in groups where index < chars.count {
            let end = min(index + g, chars.count)
            out.append(String(chars[index..<end]))
            index = end
        }
        return out.joined(separator: " ")
    }
}
