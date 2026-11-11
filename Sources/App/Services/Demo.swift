import Foundation

/// Chế độ demo để chụp ảnh cửa hàng: chỉ bật khi khởi chạy với tham số `-chansoDemo`.
/// Dữ liệu mẫu, trạng thái "đang bảo vệ" giả lập, không gọi mạng. Người dùng thật không bao giờ vào được.
enum Demo {
    static var isEnabled: Bool { ProcessInfo.processInfo.arguments.contains("-chansoDemo") }

    /// Màn mở thẳng khi khởi chạy: `-chansoDemoRoute suggestions|suggestionsBlocked|suggestionsSingles|loading|done|addBlock|community|scan|share`.
    static var route: String? {
        let args = ProcessInfo.processInfo.arguments
        guard let i = args.firstIndex(of: "-chansoDemoRoute"), i + 1 < args.count else { return nil }
        return args[i + 1]
    }

    /// Giữ vòng xoay mua/khôi phục để chụp: `-chansoDemoBusy purchase|restore`.
    static var busy: String? {
        let args = ProcessInfo.processInfo.arguments
        guard let i = args.firstIndex(of: "-chansoDemoBusy"), i + 1 < args.count else { return nil }
        return args[i + 1]
    }

    static let patterns = ["0241234xxx", "02871xxxxx", "1900xxxx"]
    static let numbers = ["0115123456", "0116888777", "0117334410"]

    static let communityInstalled = InstalledCommunityList(
        id: "demo-hn", name: "Telesale Hà Nội", countryCode: "VN", version: 3,
        patterns: ["0241xxxxxx", "0242xxxxxx", "02435xxxxx"], updatedAt: Date().addingTimeInterval(-86_400))

    static let communitySummaries: [CommunityListSummary] = [
        CommunityListSummary(id: "demo-hn", name: "Telesale Hà Nội", countryCode: "VN", patternCount: 3, numberCount: 2_100_000, userCount: 1_280, version: 4, updatedAt: Date(),
                             tags: [.telesale, .realEstate], stats: CommunityStats(reporters: 37, verified: 12, scans: 5, sourceCount: 2)),
        CommunityListSummary(id: "demo-bh", name: "Bảo hiểm, chứng khoán", countryCode: "VN", patternCount: 12, numberCount: 340, userCount: 860, version: 2, updatedAt: Date().addingTimeInterval(-3 * 86_400),
                             tags: [.insurance], stats: CommunityStats(reporters: 14, verified: 6, scans: 2)),
        CommunityListSummary(id: "demo-1900", name: "Đầu số 1900, 024, 028", countryCode: "VN", patternCount: 6, numberCount: 410_000, userCount: 2_100, version: 5, updatedAt: Date().addingTimeInterval(-7 * 86_400),
                             tags: [.loan, .debt], stats: CommunityStats(reporters: 52, verified: 21, scans: 9, sourceCount: 1)),
    ]

    static let communityDetails: [String: CommunityListDetail] = {
        let patterns: [String: [String]] = [
            "demo-hn": ["0241xxxxxx", "0242xxxxxx", "02435xxxxx"],
            "demo-bh": ["0283888xxx", "0243999xxx", "02873xxxxx", "0246688xxx"],
            "demo-1900": ["1900xxxx", "1800xxxx", "0248xxxxxx", "0287xxxxxx"],
        ]
        let sources: [String: [CommunitySource]] = [
            "demo-hn": [CommunitySource(title: "Danh sách đầu số telesale Hà Nội", url: "https://example.com/telesale-ha-noi"),
                        CommunitySource(title: "Cảnh báo cuộc gọi bất động sản", url: "https://www.example.org/canh-bao")],
            "demo-1900": [CommunitySource(title: "Đầu số đòi nợ thường gặp", url: "https://example.net/doi-no")],
        ]
        let stats: [String: CommunityStats] = [
            "0241xxxxxx": CommunityStats(reporters: 21, verified: 8, scans: 3),
            "0242xxxxxx": CommunityStats(reporters: 12, verified: 4, scans: 2),
            "0283888xxx": CommunityStats(reporters: 9, verified: 4, scans: 1),
            "1900xxxx": CommunityStats(reporters: 30, verified: 14, scans: 6),
        ]
        var result: [String: CommunityListDetail] = [:]
        for s in communitySummaries {
            let list = patterns[s.id] ?? []
            result[s.id] = CommunityListDetail(id: s.id, name: s.name, countryCode: s.countryCode, version: s.version, patterns: list,
                                               updatedAt: s.updatedAt, tags: s.tags, sources: sources[s.id] ?? [], stats: s.stats,
                                               patternStats: stats.filter { list.contains($0.key) })
        }
        return result
    }()

    static let ocrNumbers: [OCRNumber] = [
        OCRNumber(typed: "0111899123", count: 2), OCRNumber(typed: "0111899456", count: 1), OCRNumber(typed: "0111899789", count: 1),
        OCRNumber(typed: "0112123456", count: 2), OCRNumber(typed: "0112123789", count: 1),
        OCRNumber(typed: "0111123456", count: 2),
        OCRNumber(typed: "0113555777", count: 1), OCRNumber(typed: "0114111222", count: 1),
    ]

    /// Số trong ảnh đều nằm trong danh sách cộng đồng mẫu: kiểm tra màn "Đã chặn sẵn".
    static let ocrBlockedNumbers: [OCRNumber] = [
        OCRNumber(typed: "0241555111", count: 1), OCRNumber(typed: "0241777222", count: 1),
        OCRNumber(typed: "0242888333", count: 1), OCRNumber(typed: "0113555777", count: 1),
    ]

    /// Mỗi số chỉ gọi 1 lần, không cùng kiểu: kiểm tra màn "Không thấy số lặp lại" có ô tích chọn.
    static let ocrSingleNumbers: [OCRNumber] = [
        "0912345678", "0987654321", "0356789012", "0703112233", "0868455990",
        "0393771204", "0827360518", "0962048375", "0584913260", "0779205846",
    ].map { OCRNumber(typed: $0, count: 1) }

    @MainActor
    static func seed(_ store: BlockStore) {
        guard isEnabled, store.data.patterns.isEmpty else { return }
        for raw in patterns + numbers { _ = try? store.add(raw: raw) }
        try? store.install(list: communityInstalled)
        store.markReloaded(count: store.totalCount)
    }
}
