import Foundation

/// Danh sách cộng đồng đã tải về và đang dùng.
struct InstalledCommunityList: Identifiable, Codable, Hashable {
    var id: String            // id trên máy chủ
    var name: String
    var countryCode: String
    var version: Int          // phiên bản đã tải
    var patterns: [String]    // raw patterns
    var updatedAt: Date
    var autoUpdate: Bool = true
}

/// Toàn bộ dữ liệu app lưu trong App Group (store.json).
struct BlockData: Codable {
    var patterns: [BlockPattern] = []            // dãy số và số cụ thể người dùng tự chặn
    var communityLists: [InstalledCommunityList] = []
    var countryCode: String = Country.vietnam.code
    var lastReloadAt: Date?
    var lastReloadCount: Int = 0

    static func load() -> BlockData {
        guard let data = try? Data(contentsOf: AppGroup.storeURL),
              let decoded = try? JSONDecoder.chanso.decode(BlockData.self, from: data) else {
            return BlockData(countryCode: Country.forCurrentRegion().code)
        }
        return decoded
    }

    func save() throws {
        AppGroup.ensureContainer()
        let data = try JSONEncoder.chanso.encode(self)
        try data.write(to: AppGroup.storeURL, options: .atomic)
    }

    /// Mọi mục có hiệu lực: của người dùng cộng các danh sách cộng đồng.
    var allPatterns: [BlockPattern] {
        var result = patterns
        for list in communityLists {
            for raw in list.patterns {
                result.append(BlockPattern(raw: raw, countryCode: list.countryCode, source: .community(listID: list.id)))
            }
        }
        return result
    }

    var totalExpandedCount: Int { allPatterns.reduce(0) { $0 + $1.expandedCount } }
}

extension JSONEncoder {
    static var chanso: JSONEncoder {
        let e = JSONEncoder()
        e.dateEncodingStrategy = .iso8601
        e.outputFormatting = [.sortedKeys]
        return e
    }
}

extension JSONDecoder {
    static var chanso: JSONDecoder {
        let d = JSONDecoder()
        d.dateDecodingStrategy = .iso8601
        return d
    }
}
