import Foundation

/// Nhóm của một danh sách cộng đồng. Bộ cố định, mã tiếng Anh dùng chung với máy chủ; chữ hiển thị do app dịch.
/// Mã lạ nhận từ máy chủ bị bỏ qua (`CommunityTag.parse`).
enum CommunityTag: String, CaseIterable, Identifiable, Hashable, Codable {
    case telesale
    case loan
    case insurance
    case realEstate = "real_estate"
    case debt
    case scam
    case bank
    case other

    var id: String { rawValue }

    var label: String {
        switch self {
        case .telesale: return L("Telesale")
        case .loan: return L("Vay / Tín dụng")
        case .insurance: return L("Bảo hiểm")
        case .realEstate: return L("Bất động sản")
        case .debt: return L("Đòi nợ")
        case .scam: return L("Lừa đảo")
        case .bank: return L("Ngân hàng")
        case .other: return L("Khác")
        }
    }

    var symbol: String {
        switch self {
        case .telesale: return "megaphone"
        case .loan: return "creditcard"
        case .insurance: return "cross.case"
        case .realEstate: return "house"
        case .debt: return "banknote"
        case .scam: return "exclamationmark.triangle"
        case .bank: return "building.columns"
        case .other: return "ellipsis.circle"
        }
    }

    /// Đổi mảng mã từ máy chủ sang tag, bỏ mã lạ và mã lặp, giữ thứ tự cố định của bộ tag.
    static func parse(_ raws: [String]) -> [CommunityTag] {
        let set = Set(raws.compactMap(CommunityTag.init(rawValue:)))
        return allCases.filter(set.contains)
    }
}
