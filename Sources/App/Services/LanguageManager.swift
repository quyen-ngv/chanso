import Foundation
import ObjectiveC

/// Đổi ngôn ngữ ngay trong app, không cần mở lại.
/// Cách làm: thay lớp của `Bundle.main` bằng lớp con tra chuỗi trong thư mục ngôn ngữ đã chọn,
/// nên cả `Text("…")` của SwiftUI lẫn `String(localized:)` đều theo lựa chọn này.
enum AppLanguage: String, CaseIterable, Identifiable {
    case vietnamese = "vi"
    case english = "en"

    var id: String { rawValue }
    /// Tên hiện bằng chính ngôn ngữ đó, không dịch.
    var nativeName: String { self == .vietnamese ? "Tiếng Việt" : "English" }

    /// Ngôn ngữ mặc định theo iPhone: tiếng Việt nếu máy đặt tiếng Việt, còn lại tiếng Anh.
    static var systemDefault: AppLanguage {
        let preferred = Locale.preferredLanguages.first ?? "en"
        return preferred.hasPrefix("vi") ? .vietnamese : .english
    }
}

enum LanguageManager {
    private static let key = "chanso.language"
    private static var swizzled = false

    static var current: AppLanguage {
        get {
            if let raw = UserDefaults.standard.string(forKey: key), let lang = AppLanguage(rawValue: raw) { return lang }
            return .systemDefault
        }
        set {
            UserDefaults.standard.set(newValue.rawValue, forKey: key)
            // Để iOS cũng dùng ngôn ngữ này cho hộp thoại hệ thống của app ở lần mở sau.
            UserDefaults.standard.set([newValue.rawValue], forKey: "AppleLanguages")
            apply(newValue)
        }
    }

    static func apply(_ language: AppLanguage = current) {
        if !swizzled {
            object_setClass(Bundle.main, LocalizedBundle.self)
            swizzled = true
        }
        if let path = Bundle.main.path(forResource: language.rawValue, ofType: "lproj"), let bundle = Bundle(path: path) {
            LocalizedBundle.languageBundle = bundle
        } else {
            LocalizedBundle.languageBundle = nil
        }
    }

    static var locale: Locale { Locale(identifier: current == .vietnamese ? "vi_VN" : "en_US") }
}

/// Tra chuỗi theo ngôn ngữ đang chọn trong app. Dùng thay cho `String(localized:)`.
func L(_ value: String.LocalizationValue) -> String {
    if let bundle = LocalizedBundle.languageBundle {
        return String(localized: value, bundle: bundle, locale: LanguageManager.locale)
    }
    return String(localized: value, locale: LanguageManager.locale)
}

final class LocalizedBundle: Bundle, @unchecked Sendable {
    static var languageBundle: Bundle?

    override func localizedString(forKey key: String, value: String?, table tableName: String?) -> String {
        if let bundle = Self.languageBundle {
            return bundle.localizedString(forKey: key, value: value, table: tableName)
        }
        return super.localizedString(forKey: key, value: value, table: tableName)
    }
}
