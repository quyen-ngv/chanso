import Foundation

/// Danh sách cộng đồng trên máy chủ (tóm tắt).
/// Các trường sau `updatedAt` có thể thiếu (máy chủ cũ / dữ liệu cũ): decode mặc định rỗng / 0.
struct CommunityListSummary: Codable, Identifiable, Hashable {
    var id: String
    var name: String
    var countryCode: String
    var patternCount: Int
    var numberCount: Int
    var userCount: Int
    var version: Int
    var updatedAt: Date
    var tags: [CommunityTag] = []
    var stats: CommunityStats = CommunityStats()
}

/// Số liệu xác minh của một danh sách hoặc một dãy số.
struct CommunityStats: Codable, Hashable {
    /// Số người đã gửi (một máy đã xác thực tính 1 lần).
    var reporters = 0
    /// Số máy khác nhau gửi qua app thật (Apple App Attest).
    var verified = 0
    /// Trong số máy đã xác thực, bao nhiêu máy lấy dãy này từ ảnh chụp màn hình.
    var scans = 0
    /// Số nguồn trên internet do quản trị viên nhập (chỉ có ở cấp danh sách).
    var sourceCount = 0

    var isEmpty: Bool { reporters == 0 && verified == 0 && scans == 0 && sourceCount == 0 }

    enum CodingKeys: String, CodingKey { case reporters, verified, scans, sourceCount }

    init(reporters: Int = 0, verified: Int = 0, scans: Int = 0, sourceCount: Int = 0) {
        self.reporters = reporters
        self.verified = verified
        self.scans = scans
        self.sourceCount = sourceCount
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        reporters = (try? c.decodeIfPresent(Int.self, forKey: .reporters)) ?? 0
        verified = (try? c.decodeIfPresent(Int.self, forKey: .verified)) ?? 0
        scans = (try? c.decodeIfPresent(Int.self, forKey: .scans)) ?? 0
        sourceCount = (try? c.decodeIfPresent(Int.self, forKey: .sourceCount)) ?? 0
    }
}

/// Nguồn trên internet của một danh sách, do quản trị viên nhập.
struct CommunitySource: Codable, Hashable {
    var title: String
    var url: String

    var link: URL? {
        guard let u = URL(string: url), let scheme = u.scheme?.lowercased(), scheme == "https" || scheme == "http", u.host != nil else { return nil }
        return u
    }
    var host: String {
        let h = link?.host ?? url
        return h.hasPrefix("www.") ? String(h.dropFirst(4)) : h
    }
}

/// Nội dung đầy đủ một danh sách.
struct CommunityListDetail: Codable {
    var id: String
    var name: String
    var countryCode: String
    var version: Int
    var patterns: [String]
    var updatedAt: Date
    var tags: [CommunityTag] = []
    var sources: [CommunitySource] = []
    /// `sourceCount` = số nguồn trong `sources`.
    var stats: CommunityStats = CommunityStats()
    /// Theo dãy số đã chuẩn hoá; chỉ có mục cho dãy có người báo.
    var patternStats: [String: CommunityStats] = [:]
}

private enum CommunityKeys: String, CodingKey {
    case id, name, countryCode, patternCount, numberCount, userCount, version, updatedAt, patterns
    case tags, sources, patternStats
}

private extension KeyedDecodingContainer where K == CommunityKeys {
    /// Mã tag lạ bị bỏ; thiếu hoặc sai kiểu thì rỗng.
    func tags() -> [CommunityTag] {
        CommunityTag.parse((try? decodeIfPresent([String].self, forKey: .tags)) ?? [])
    }
}

extension CommunityListSummary {
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CommunityKeys.self)
        id = try c.decode(String.self, forKey: .id)
        name = try c.decode(String.self, forKey: .name)
        countryCode = try c.decode(String.self, forKey: .countryCode)
        patternCount = try c.decode(Int.self, forKey: .patternCount)
        numberCount = try c.decode(Int.self, forKey: .numberCount)
        userCount = try c.decode(Int.self, forKey: .userCount)
        version = try c.decode(Int.self, forKey: .version)
        updatedAt = try c.decode(Date.self, forKey: .updatedAt)
        tags = c.tags()
        stats = try CommunityStats(from: decoder)
    }

    func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: CommunityKeys.self)
        try c.encode(id, forKey: .id)
        try c.encode(name, forKey: .name)
        try c.encode(countryCode, forKey: .countryCode)
        try c.encode(patternCount, forKey: .patternCount)
        try c.encode(numberCount, forKey: .numberCount)
        try c.encode(userCount, forKey: .userCount)
        try c.encode(version, forKey: .version)
        try c.encode(updatedAt, forKey: .updatedAt)
        try c.encode(tags.map(\.rawValue), forKey: .tags)
        try stats.encode(to: encoder)
    }
}

extension CommunityListDetail {
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CommunityKeys.self)
        id = try c.decode(String.self, forKey: .id)
        name = try c.decode(String.self, forKey: .name)
        countryCode = try c.decode(String.self, forKey: .countryCode)
        version = try c.decode(Int.self, forKey: .version)
        patterns = try c.decode([String].self, forKey: .patterns)
        updatedAt = try c.decode(Date.self, forKey: .updatedAt)
        tags = c.tags()
        sources = (try? c.decodeIfPresent([CommunitySource].self, forKey: .sources)) ?? []
        stats = try CommunityStats(from: decoder)
        stats.sourceCount = sources.count
        let raw = (try? c.decodeIfPresent([String: CommunityStats].self, forKey: .patternStats)) ?? [:]
        patternStats = Dictionary(raw.map { (BlockPattern.normalize($0.key), $0.value) }, uniquingKeysWith: { a, _ in a })
    }

    func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: CommunityKeys.self)
        try c.encode(id, forKey: .id)
        try c.encode(name, forKey: .name)
        try c.encode(countryCode, forKey: .countryCode)
        try c.encode(version, forKey: .version)
        try c.encode(patterns, forKey: .patterns)
        try c.encode(updatedAt, forKey: .updatedAt)
        try c.encode(tags.map(\.rawValue), forKey: .tags)
        try c.encode(sources, forKey: .sources)
        try c.encode(patternStats, forKey: .patternStats)
        try stats.encode(to: encoder)
    }
}

/// Dãy số / số trong bản gửi đến từ đâu.
enum SubmissionOrigin: String, Codable {
    /// Lấy từ ảnh chụp màn hình (màn Gợi ý chặn sau khi đọc số từ ảnh).
    case scan
    /// Người dùng tự gõ.
    case manual
    /// Từ một danh sách cộng đồng.
    case community

    init(_ source: BlockPattern.Source) {
        switch source {
        case .suggestion: self = .scan
        case .manual: self = .manual
        case .community: self = .community
        }
    }
}

struct CommunitySubmission: Codable {
    var name: String
    var countryCode: String
    var patterns: [String]
    var appVersion: String
    /// Mã tag (`CommunityTag.rawValue`); app bắt buộc chọn ít nhất 1.
    var tags: [String] = []
    /// Nguồn gốc theo từng dãy số (khoá là `raw`).
    var origins: [String: SubmissionOrigin] = [:]
    /// Có khi gửi kèm xác thực App Attest; nil thì không có trong JSON.
    var challenge: String?
    /// Token APNs của máy, để máy chủ báo khi danh sách được duyệt; nil nếu chưa bật thông báo.
    var pushToken: String?
}

/// Trả lời của POST /submissions (202). Mọi trường đều có thể thiếu.
struct SubmissionResult: Decodable {
    var verified: Bool?
    var attestError: String?
}

/// Máy chủ Chanso: lấy danh sách đã duyệt theo nước, tải một danh sách, gửi danh sách lên để duyệt.
/// Không gửi bất kỳ thông tin nào về người dùng ngoài mã nước và các số đang chặn.
final class CommunityAPI {
    static let shared = CommunityAPI()
    let baseURL = URL(string: "https://chanso.livyatan.buzz/api/v1")!
    private let session: URLSession

    init(session: URLSession = .shared) { self.session = session }

    enum APIError: LocalizedError {
        case badStatus(Int)
        case offline

        var errorDescription: String? {
            switch self {
            case .badStatus(let code): return L("Máy chủ trả lời lỗi (\(code)). Hãy thử lại sau.")
            case .offline: return L("Không có mạng. Hãy kiểm tra Wi-Fi hoặc 4G rồi thử lại.")
            }
        }
    }

    func lists(country: String) async throws -> [CommunityListSummary] {
        var comps = URLComponents(url: baseURL.appendingPathComponent("lists"), resolvingAgainstBaseURL: false)!
        comps.queryItems = [URLQueryItem(name: "country", value: country)]
        return try await get(comps.url!)
    }

    /// `preview: true` chỉ xem nội dung, máy chủ không tính là một lượt tải.
    func list(id: String, preview: Bool = false) async throws -> CommunityListDetail {
        var comps = URLComponents(url: baseURL.appendingPathComponent("lists/\(id)"), resolvingAgainstBaseURL: false)!
        if preview { comps.queryItems = [URLQueryItem(name: "preview", value: "1")] }
        return try await get(comps.url!)
    }

    /// Gửi danh sách lên để duyệt, kèm xác thực App Attest nếu máy hỗ trợ (xem AttestService).
    /// Bước xác thực nào hỏng thì gửi như bản chưa xác thực: máy chủ luôn nhận bản gửi.
    func submit(_ submission: CommunitySubmission) async throws {
        var request = URLRequest(url: baseURL.appendingPathComponent("submissions"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        if let signed = await AttestService.shared.sign(submission, api: self) {
            request.httpBody = signed.body
            request.setValue(signed.keyId, forHTTPHeaderField: "X-Chanso-Key-Id")
            request.setValue(signed.assertion, forHTTPHeaderField: "X-Chanso-Assertion")
        } else {
            var plain = submission
            plain.challenge = nil
            request.httpBody = try JSONEncoder.chanso.encode(plain)
        }
        let (data, response) = try await perform(request)
        guard (200..<300).contains(response.statusCode) else { throw APIError.badStatus(response.statusCode) }
        if let result = try? JSONDecoder.chanso.decode(SubmissionResult.self, from: data), result.attestError == "unknown_key" {
            // Máy chủ không biết khoá này (vd. dữ liệu máy chủ bị xoá): lần sau tạo và đăng ký khoá mới.
            await AttestService.shared.discardKey()
        }
    }

    // MARK: App Attest

    struct AttestRejected: Error { var code: String? }

    private struct ChallengeResponse: Decodable { var challenge: String }
    private struct ErrorResponse: Decodable { var code: String? }

    /// GET /attest/challenge: chuỗi dùng một lần, hết hạn sau 5 phút.
    func attestChallenge() async throws -> String {
        let response: ChallengeResponse = try await get(baseURL.appendingPathComponent("attest/challenge"))
        return response.challenge
    }

    /// POST /attest: đăng ký khoá App Attest. 400 thì ném `AttestRejected` kèm `code` ("attest_invalid" | "challenge").
    func registerAttestKey(keyId: String, attestation: Data, challenge: String) async throws {
        var request = URLRequest(url: baseURL.appendingPathComponent("attest"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONEncoder.chanso.encode([
            "keyId": keyId,
            "attestation": attestation.base64EncodedString(),
            "challenge": challenge,
        ])
        let (data, response) = try await perform(request)
        if response.statusCode == 400 {
            throw AttestRejected(code: (try? JSONDecoder.chanso.decode(ErrorResponse.self, from: data))?.code)
        }
        guard (200..<300).contains(response.statusCode) else { throw APIError.badStatus(response.statusCode) }
    }

    private func get<T: Decodable>(_ url: URL) async throws -> T {
        let (data, response) = try await perform(URLRequest(url: url))
        guard (200..<300).contains(response.statusCode) else { throw APIError.badStatus(response.statusCode) }
        return try JSONDecoder.chanso.decode(T.self, from: data)
    }

    // MARK: Thông báo đẩy

    struct Device: Encodable {
        struct Prefs: Encodable { var approved, newLists, listUpdates, reminders: Bool }
        var token: String
        var environment: String
        var countryCode: String
        var language: String
        var trialEnd: Date?
        var purchased: Bool
        var prefs: Prefs
        var installed: [String]
    }

    /// POST /devices: đăng ký hoặc cập nhật máy nhận thông báo. Lỗi mạng thì bỏ qua, lần mở sau gửi lại.
    func registerDevice(_ device: Device) async {
        var request = URLRequest(url: baseURL.appendingPathComponent("devices"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try? JSONEncoder.chanso.encode(device)
        _ = try? await perform(request)
    }

    /// DELETE /devices/{token}: người dùng tắt hết các loại thông báo.
    func deleteDevice(token: String) async {
        var request = URLRequest(url: baseURL.appendingPathComponent("devices/\(token)"))
        request.httpMethod = "DELETE"
        _ = try? await perform(request)
    }

    private func perform(_ request: URLRequest) async throws -> (Data, HTTPURLResponse) {
        do {
            let (data, response) = try await session.data(for: request)
            return (data, response as? HTTPURLResponse ?? HTTPURLResponse())
        } catch let error as URLError where error.code == .notConnectedToInternet || error.code == .cannotFindHost || error.code == .timedOut {
            throw APIError.offline
        }
    }
}
