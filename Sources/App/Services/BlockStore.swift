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
                case .empty: return L("Bạn chưa gõ số.")
                case .badCharacters: return L("Chỉ gõ chữ số và x.")
                case .tooManyWildcards: return L("Nhiều nhất 6 chữ x. Hãy gõ thêm số đầu.")
                case .badLength(let allowed):
                    return L("Số phải dài từ \(allowed.lowerBound) đến \(allowed.upperBound) chữ số.")
                }
            case .duplicate: return L("Số này đã có trong danh sách chặn.")
            case .overLimit(let total):
                return L("Danh sách sẽ có \(total.formatted()) số, vượt mức iPhone nạp được (\(BlockPattern.maxTotalNumbers.formatted()) số). Hãy bỏ bớt dãy số có nhiều x.")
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
        if totalCount > BlockPattern.maxTotalNumbers { throw StoreError.overLimit(total: totalCount) }
        let numbers = NumberFile.build(from: data.allPatterns)
        try NumberFile.write(numbers)
        return numbers.count
    }

    /// Kế hoạch nạp: so danh sách mới với bản iPhone đang giữ; thay đổi nhỏ thì chỉ gửi phần khác biệt.
    struct ReloadPlan {
        var mode: ReloadProgress.Mode
        var total: Int          // số lượng extension phải xử lý (để vẽ tiến độ)
        var finalCount: Int     // tổng số iPhone sẽ giữ sau khi xong
    }

    func prepareReload() throws -> ReloadPlan {
        if totalCount > BlockPattern.maxTotalNumbers { throw StoreError.overLimit(total: totalCount) }
        let fm = FileManager.default
        // Chưa có bản sao (máy vừa cập nhật từ bản cũ): numbers.bin hiện tại chính là thứ iPhone đang giữ
        // nếu lần nạp trước thành công, nên lấy nó làm mốc thay vì nạp lại cả danh sách.
        if !fm.fileExists(atPath: AppGroup.loadedURL.path), data.lastReloadAt != nil, !isDirtyFromFailure,
           NumberFile.count() == data.lastReloadCount, data.lastReloadCount > 0 {
            try? fm.copyItem(at: AppGroup.numbersURL, to: AppGroup.loadedURL)
        }
        let numbers = NumberFile.build(from: data.allPatterns)
        try NumberFile.write(numbers)
        guard fm.fileExists(atPath: AppGroup.loadedURL.path), data.lastReloadAt != nil else {
            return ReloadPlan(mode: .full, total: numbers.count, finalCount: numbers.count)
        }
        let loaded = try NumberFile.readAll(at: AppGroup.loadedURL)
        let (remove, add) = NumberFile.diff(old: loaded, new: numbers)
        let changes = remove.count + add.count
        // Thay đổi lớn hơn một nửa danh sách thì nạp lại cả cho chắc.
        if changes == 0 || changes > max(numbers.count, 1) / 2 {
            return ReloadPlan(mode: .full, total: numbers.count, finalCount: numbers.count)
        }
        try NumberFile.write(remove, to: AppGroup.deltaRemoveURL)
        try NumberFile.write(add, to: AppGroup.deltaAddURL)
        return ReloadPlan(mode: .delta, total: changes, finalCount: numbers.count)
    }

    /// Lần nạp gần nhất thất bại: numbers.bin không chắc khớp với iPhone.
    private var isDirtyFromFailure: Bool { ReloadProgress.read()?.state == .failed }

    /// Nạp thành công: numbers.bin trở thành bản iPhone đang giữ.
    func markReloaded(count: Int) {
        data.lastReloadAt = Date()
        data.lastReloadCount = count
        let fm = FileManager.default
        try? fm.removeItem(at: AppGroup.loadedURL)
        try? fm.copyItem(at: AppGroup.numbersURL, to: AppGroup.loadedURL)
        try? fm.removeItem(at: AppGroup.deltaRemoveURL)
        try? fm.removeItem(at: AppGroup.deltaAddURL)
        persist(dirty: false)
    }

    private func persist(dirty: Bool = true) {
        isDirty = dirty
        do { try data.save() } catch { print("Chanso: không lưu được store: \(error)") }
    }
}
