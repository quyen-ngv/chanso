import CryptoKit
import DeviceCheck
import Foundation

/// Apple App Attest cho bản gửi danh sách cộng đồng: chứng minh bản gửi đến từ app Chanso thật trên một iPhone thật,
/// để máy chủ đếm được số máy khác nhau và bỏ bản gửi giả. Khoá là khoá ngẫu nhiên Secure Enclave tạo cho mỗi lần cài app,
/// không gắn với tên, số điện thoại hay Apple ID. `keyId` chỉ là mã công khai của khoá nên lưu ở UserDefaults.
///
/// Không khai báo entitlement `com.apple.developer.devicecheck.appattest-environment`: khi thiếu, iOS tự dùng môi trường
/// development cho bản ký development (chạy từ Xcode) và production cho bản TestFlight / App Store. Máy chủ chấp nhận cả hai.
///
/// Mọi lỗi đều im lặng: máy không hỗ trợ (simulator, máy cũ), không có mạng, Apple từ chối… thì `sign` trả nil
/// và bản gửi đi như bản chưa xác thực.
actor AttestService {
    static let shared = AttestService()

    private let defaults: UserDefaults
    private static let keyIdKey = "attest.keyId"
    private static let registeredKey = "attest.registered"

    /// Đang đăng ký khoá: các lần gửi cùng lúc chờ chung một lần đăng ký.
    private var registering: Task<String, Error>?

    init(defaults: UserDefaults = .standard) { self.defaults = defaults }

    nonisolated var isSupported: Bool { DCAppAttestService.shared.isSupported }

    struct Signed {
        /// Đúng các byte body HTTP phải gửi đi (đã ký).
        var body: Data
        var keyId: String
        /// base64 của assertion.
        var assertion: String
    }

    /// Lấy challenge mới, mã hoá bản gửi kèm challenge đúng một lần rồi ký đúng các byte đó.
    /// Trả nil nếu bước nào hỏng: người gọi gửi bản không xác thực.
    func sign(_ submission: CommunitySubmission, api: CommunityAPI) async -> Signed? {
        guard isSupported else { return nil }
        do {
            let keyId = try await registeredKeyId(api: api)
            var body = submission
            body.challenge = try await api.attestChallenge()
            let data = try JSONEncoder.chanso.encode(body)
            let assertion = try await DCAppAttestService.shared.generateAssertion(keyId, clientDataHash: Self.sha256(data))
            return Signed(body: data, keyId: keyId, assertion: assertion.base64EncodedString())
        } catch {
            if Self.isInvalidKey(error) { discardKey() }
            return nil
        }
    }

    /// Xoá khoá đã lưu; lần gửi sau tạo và đăng ký khoá mới.
    func discardKey() {
        defaults.removeObject(forKey: Self.keyIdKey)
        defaults.removeObject(forKey: Self.registeredKey)
    }

    // MARK: - Đăng ký khoá (mỗi lần cài app làm 1 lần)

    private func registeredKeyId(api: CommunityAPI) async throws -> String {
        if let keyId = defaults.string(forKey: Self.keyIdKey), defaults.bool(forKey: Self.registeredKey) { return keyId }
        if let registering { return try await registering.value }
        let task = Task { try await self.register(api: api) }
        registering = task
        defer { registering = nil }
        return try await task.value
    }

    private func register(api: CommunityAPI) async throws -> String {
        let service = DCAppAttestService.shared
        let keyId: String
        if let stored = defaults.string(forKey: Self.keyIdKey) {
            keyId = stored
        } else {
            keyId = try await service.generateKey()
            defaults.set(keyId, forKey: Self.keyIdKey)
            defaults.set(false, forKey: Self.registeredKey)
        }
        let challenge = try await api.attestChallenge()
        let attestation: Data
        do {
            attestation = try await service.attestKey(keyId, clientDataHash: Self.sha256(Data(challenge.utf8)))
        } catch {
            // Khoá hỏng (vd. app được khôi phục sang máy khác): bỏ để lần sau tạo khoá mới.
            if Self.isInvalidKey(error) { discardKey() }
            throw error
        }
        do {
            try await api.registerAttestKey(keyId: keyId, attestation: attestation, challenge: challenge)
        } catch {
            // Khoá đã được Apple chứng thực mà máy chủ chưa nhận (attest_invalid, challenge hết hạn, mất mạng…):
            // bỏ hẳn cho chắc thay vì thử chứng thực lại cùng khoá; tạo khoá mới không tốn gì.
            discardKey()
            throw error
        }
        defaults.set(true, forKey: Self.registeredKey)
        return keyId
    }

    private static func isInvalidKey(_ error: Error) -> Bool {
        (error as? DCError)?.code == .invalidKey
    }

    private static func sha256(_ data: Data) -> Data { Data(SHA256.hash(data: data)) }
}
