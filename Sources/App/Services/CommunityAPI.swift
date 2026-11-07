import Foundation

/// Danh sách cộng đồng trên máy chủ (tóm tắt).
struct CommunityListSummary: Codable, Identifiable, Hashable {
    var id: String
    var name: String
    var countryCode: String
    var patternCount: Int
    var numberCount: Int
    var userCount: Int
    var version: Int
    var updatedAt: Date
}

/// Nội dung đầy đủ một danh sách.
struct CommunityListDetail: Codable {
    var id: String
    var name: String
    var countryCode: String
    var version: Int
    var patterns: [String]
    var updatedAt: Date
}

struct CommunitySubmission: Codable {
    var name: String
    var countryCode: String
    var patterns: [String]
    var appVersion: String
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

    func submit(_ submission: CommunitySubmission) async throws {
        var request = URLRequest(url: baseURL.appendingPathComponent("submissions"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONEncoder.chanso.encode(submission)
        let (_, response) = try await perform(request)
        guard (200..<300).contains(response.statusCode) else { throw APIError.badStatus(response.statusCode) }
    }

    private func get<T: Decodable>(_ url: URL) async throws -> T {
        let (data, response) = try await perform(URLRequest(url: url))
        guard (200..<300).contains(response.statusCode) else { throw APIError.badStatus(response.statusCode) }
        return try JSONDecoder.chanso.decode(T.self, from: data)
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
