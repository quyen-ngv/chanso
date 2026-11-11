import Foundation
import Combine

/// Nguồn dữ liệu duy nhất của app: dãy số, số, danh sách cộng đồng, quốc gia.
@MainActor
final class BlockStore: ObservableObject {
    @Published private(set) var data: BlockData
    /// Có thay đổi chưa đưa vào iPhone.
    @Published private(set) var isDirty = false

    init() {
        data = BlockData.load()
        isDirty = data.lastReloadAt == nil && !data.allPatterns.isEmpty
    }

    var country: Country { Country.byCode(data.countryCode) ?? .vietnam }

    var patterns: [BlockPattern] { data.patterns.filter { $0.isPattern } }
    var singleNumbers: [BlockPattern] { data.patterns.filter { !$0.isPattern } }
    /// Đếm cả các dãy số và số trong danh sách cộng đồng đang dùng (cho thẻ trạng thái ở Trang chính).
    var allPatternCount: Int { data.allPatterns.filter { $0.isPattern }.count }
    var allSingleCount: Int { data.allPatterns.filter { !$0.isPattern }.count }
    var communityLists: [InstalledCommunityList] { data.communityLists }

    /// Tổng số đang chặn (ước tính, chưa bỏ trùng).
    var totalCount: Int { data.totalExpandedCount }

    enum StoreError: LocalizedError {
        case invalid(BlockPattern.ValidationError)
        case duplicate
        case overLimit(total: Int)
        case notEnoughSpace(needed: Int64, available: Int64)

        var errorDescription: String? {
            switch self {
            case .invalid(let e):
                switch e {
                case .empty: return L("Bạn chưa gõ số.")
                case .badCharacters: return L("Chỉ gõ chữ số và x.")
                case .tooManyWildcards: return L("Nhiều nhất 7 chữ x. Hãy gõ thêm số đầu.")
                case .badLength(let allowed):
                    return L("Số phải dài từ \(allowed.lowerBound) đến \(allowed.upperBound) chữ số.")
                }
            case .duplicate: return L("Số này đã có trong danh sách chặn.")
            case .overLimit(let total):
                return L("Danh sách sẽ có \(total.formatted()) số, vượt mức iPhone nạp được (\(BlockPattern.maxTotalNumbers.formatted()) số). Hãy bỏ bớt dãy số có nhiều x.")
            case .notEnoughSpace(let needed, let available):
                return L("iPhone không đủ dung lượng trống: cần khoảng \(needed.formatted(.byteCount(style: .file))), còn \(available.formatted(.byteCount(style: .file))). Hãy xoá bớt ảnh, video hoặc ứng dụng, hoặc bỏ bớt dãy số có nhiều x.")
            }
        }
    }

    @discardableResult
    func add(raw: String, source: BlockPattern.Source = .manual) throws -> BlockPattern {
        if let error = BlockPattern.validate(raw, country: country) { throw StoreError.invalid(error) }
        let pattern = BlockPattern(raw: raw, countryCode: country.code, source: source)
        if data.patterns.contains(where: { $0.raw == pattern.raw }) { throw StoreError.duplicate }
        let total = totalCount + pattern.expandedCount
        if total > BlockPattern.maxTotalNumbers { throw StoreError.overLimit(total: total) }
        if let e = spaceError(forTotal: total) { throw e }
        data.patterns.insert(pattern, at: 0)
        persist()
        return pattern
    }

    func remove(id: UUID) {
        data.patterns.removeAll { $0.id == id }
        persist()
    }

    func setCountry(_ country: Country) {
        guard country.code != data.countryCode else { return }
        data.countryCode = country.code
        persist()
    }

    /// Đã có mục nào chặn số này chưa (số cụ thể hoặc dãy bao trùm).
    func isBlocked(typed: String) -> Bool {
        data.allPatterns.contains { $0.matches(typed: typed) }
    }

    /// Tổng số sau khi thêm hoặc thay danh sách này (chưa bỏ trùng).
    func totalCount(ifInstalling list: InstalledCommunityList) -> Int {
        let others = data.communityLists.filter { $0.id != list.id }
        let country = Country.byCode(list.countryCode) ?? self.country
        let listCount = list.patterns.reduce(0) { $0 + BlockPattern(raw: $1, countryCode: country.code).expandedCount }
        let othersCount = others.reduce(0) { acc, l in
            acc + l.patterns.reduce(0) { $0 + BlockPattern(raw: $1, countryCode: l.countryCode).expandedCount }
        }
        return data.patterns.reduce(0) { $0 + $1.expandedCount } + othersCount + listCount
    }

    func install(list: InstalledCommunityList) throws {
        let total = totalCount(ifInstalling: list)
        if total > BlockPattern.maxTotalNumbers { throw StoreError.overLimit(total: total) }
        if let e = spaceError(forTotal: total) { throw e }
        data.communityLists.removeAll { $0.id == list.id }
        data.communityLists.insert(list, at: 0)
        persist()
    }

    func removeCommunity(id: String) {
        data.communityLists.removeAll { $0.id == id }
        persist()
    }

    func installedList(id: String) -> InstalledCommunityList? {
        data.communityLists.first { $0.id == id }
    }

    /// Lỗi nếu ổ không đủ chỗ để ghi `total` số (cận trên) vào numbers.bin. nil nếu đủ hoặc không đọc được dung lượng.
    func spaceError(forTotal total: Int) -> StoreError? {
        do {
            try NumberFile.checkSpace(forUpperBound: total)
            return nil
        } catch let e as NumberFile.NotEnoughSpace {
            return .notEnoughSpace(needed: e.needed, available: e.available)
        } catch {
            return nil
        }
    }

    /// Ghi numbers.bin cho extension, chạy ngoài luồng chính (100 triệu số mất nhiều giây). Trả về số lượng đã ghi.
    func writeNumberFile() async throws -> Int {
        if totalCount > BlockPattern.maxTotalNumbers { throw StoreError.overLimit(total: totalCount) }
        let patterns = data.allPatterns
        do {
            return try await Task.detached(priority: .userInitiated) {
                try NumberFile.build(from: patterns)
            }.value
        } catch let e as NumberFile.NotEnoughSpace {
            throw StoreError.notEnoughSpace(needed: e.needed, available: e.available)
        }
    }

    func markReloaded(count: Int) {
        data.lastReloadAt = Date()
        data.lastReloadCount = count
        persist(dirty: false)
    }

    private func persist(dirty: Bool = true) {
        isDirty = dirty
        do { try data.save() } catch { print("Chanso: không lưu được store: \(error)") }
    }
}
