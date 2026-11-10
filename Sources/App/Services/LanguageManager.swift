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
        Country.displayLocale = Locale(identifier: language == .vietnamese ? "vi_VN" : "en_US")
    }

    static var locale: Locale { Locale(identifier: current == .vietnamese ? "vi_VN" : "en_US") }
}

/// Tra chuỗi theo ngôn ngữ đang chọn trong app. Dùng thay cho `String(localized:)`.
func L(_ value: String.LocalizationValue) -> String {
    // `String(localized:bundle:)` bỏ qua thư mục .lproj truyền vào và tra theo ngôn ngữ của tiến trình
    // (ngôn ngữ lúc mở app), nên đổi ngôn ngữ giữa chừng thì chữ qua `L()` vẫn giữ ngôn ngữ cũ.
    // Vì vậy tự tra khoá trong thư mục ngôn ngữ đang chọn rồi tự điền tham số.
    if let bundle = LocalizedBundle.languageBundle, let (key, args) = localizationParts(value) {
        let format = bundle.localizedString(forKey: key, value: key, table: nil)
        return args.isEmpty ? format : String(format: format, locale: LanguageManager.locale, arguments: args)
    }
    return String(localized: value, locale: LanguageManager.locale)
}

/// Tách khoá ("Chặn %lld nhóm") và tham số từ `LocalizationValue` bằng Mirror.
/// Foundation không công khai hai phần này; đọc không được thì trả nil để quay về `String(localized:)`.
private func localizationParts(_ value: String.LocalizationValue) -> (String, [CVarArg])? {
    let children = Mirror(reflecting: value).children
    guard let key = children.first(where: { $0.label == "key" })?.value as? String,
          let rawArgs = children.first(where: { $0.label == "arguments" })?.value as? [Any] else { return nil }
    var args: [CVarArg] = []
    for arg in rawArgs {
        // FormatArgument → storage → value
        guard let storage = Mirror(reflecting: arg).children.first?.value,
              let inner = Mirror(reflecting: storage).children.first?.value else { return nil }
        switch inner {
        case let v as Int: args.append(v)
        case let v as Int64: args.append(v)
        case let v as Int32: args.append(v)
        case let v as UInt: args.append(v)
        case let v as Double: args.append(v)
        case let v as Float: args.append(Double(v))
        case let v as String: args.append(v)
        case let v as Substring: args.append(String(v))
        default: return nil
        }
    }
    return (key, args)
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
