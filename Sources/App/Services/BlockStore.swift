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
    var communityLists: [InstalledCommunityList] { data.communityLists }

    /// Tổng số đang chặn (ước tính, chưa bỏ trùng).
    var totalCount: Int { data.totalExpandedCount }

    enum StoreError: LocalizedError {
        case invalid(BlockPattern.ValidationError)
        case duplicate
        case overLimit(total: Int)

        var errorDescription: String? {
            switch self {
            case .invalid(let e):
                switch e {
                case .empty: return String(localized: "Bạn chưa gõ số.")
                case .badCharacters: return String(localized: "Chỉ gõ chữ số và x.")
                case .tooManyWildcards: return String(localized: "Nhiều nhất 6 chữ x. Hãy gõ thêm số đầu.")
                case .badLength(let allowed):
                    return String(localized: "Số phải dài từ \(allowed.lowerBound) đến \(allowed.upperBound) chữ số.")
                }
            case .duplicate: return String(localized: "Số này đã có trong danh sách chặn.")
            case .overLimit(let total):
                return String(localized: "Danh sách sẽ có \(total.formatted()) số, vượt mức iPhone nạp được. Hãy gõ thêm số đầu.")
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

    func install(list: InstalledCommunityList) {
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

    /// Ghi numbers.bin cho extension. Trả về số lượng đã ghi.
    func writeNumberFile() throws -> Int {
        let numbers = NumberFile.build(from: data.allPatterns)
        try NumberFile.write(numbers)
        return numbers.count
    }

    func markReloaded(count: Int) {
        data.lastReloadAt = Date()
        data.lastReloadCount = count
        persist(dirty: false)
    }

    private func persist(dirty: Bool = true) {
        isDirty = dirty
        do { try data.save() } catch { print("chanso: không lưu được store: \(error)") }
    }
}
