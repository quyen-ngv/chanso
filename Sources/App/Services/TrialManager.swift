import Foundation
import Security
import Combine

/// Dùng thử 3 ngày. Ngày bắt đầu lưu ở Keychain và iCloud Key-Value để xoá app cài lại không được thêm.
@MainActor
final class TrialManager: ObservableObject {
    static let trialDays = 3
    private static let keychainAccount = "buzz.livyatan.chanso.trialStart"
    private static let kvKey = "trialStart"

    /// Hết dùng thử quá số ngày này mà cài lại app thì được thử lại 3 ngày.
    static let renewAfterDays = 30
    private static let installedKey = "chanso.installed"

    @Published private(set) var startDate: Date

    init() {
        #if DEBUG
        // Chỉ bản debug: giả lập đã hết dùng thử (bắt đầu 4 ngày trước), không ghi vào Keychain hay iCloud.
        if ProcessInfo.processInfo.arguments.contains("-chansoTrialExpired") {
            startDate = Date().addingTimeInterval(-4 * 86_400)
            return
        }
        #endif
        let kv = NSUbiquitousKeyValueStore.default
        kv.synchronize()
        let fromCloud = kv.object(forKey: Self.kvKey) as? Date
        let fromKeychain = Self.readKeychainDate()
        var start = [fromCloud, fromKeychain].compactMap { $0 }.min() ?? Date()

        // UserDefaults bị xoá khi gỡ app, Keychain và iCloud thì không: đó là dấu hiệu cài lại.
        let freshInstall = !UserDefaults.standard.bool(forKey: Self.installedKey)
        if freshInstall, fromCloud != nil || fromKeychain != nil {
            let end = Calendar.current.date(byAdding: .day, value: Self.trialDays, to: start) ?? start
            let renewAt = Calendar.current.date(byAdding: .day, value: Self.renewAfterDays, to: end) ?? end
            if Date() >= renewAt { start = Date() }       // cài lại sau hơn 1 tháng: cho thử lại
        }
        UserDefaults.standard.set(true, forKey: Self.installedKey)
        startDate = start
        if fromKeychain != start { Self.writeKeychainDate(start) }
        if fromCloud != start { kv.set(start, forKey: Self.kvKey); kv.synchronize() }
    }

    var endDate: Date { Calendar.current.date(byAdding: .day, value: Self.trialDays, to: startDate) ?? startDate }

    var isActive: Bool { Date() < endDate }

    /// Số ngày còn lại, làm tròn lên, tối thiểu 0.
    var daysLeft: Int {
        let seconds = endDate.timeIntervalSinceNow
        guard seconds > 0 else { return 0 }
        return Int((seconds / 86_400).rounded(.up))
    }

    // MARK: Keychain

    private static func readKeychainDate() -> Date? {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrAccount as String: keychainAccount,
            kSecReturnData as String: true,
            kSecMatchLimit as String: kSecMatchLimitOne,
        ]
        var item: CFTypeRef?
        guard SecItemCopyMatching(query as CFDictionary, &item) == errSecSuccess,
              let data = item as? Data, data.count == 8 else { return nil }
        let seconds = data.withUnsafeBytes { $0.loadUnaligned(as: Double.self) }
        return Date(timeIntervalSince1970: seconds)
    }

    private static func writeKeychainDate(_ date: Date) {
        var seconds = date.timeIntervalSince1970
        let data = withUnsafeBytes(of: &seconds) { Data($0) }
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrAccount as String: keychainAccount,
        ]
        SecItemDelete(query as CFDictionary)
        var add = query
        add[kSecValueData as String] = data
        add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlock
        SecItemAdd(add as CFDictionary, nil)
    }
}
