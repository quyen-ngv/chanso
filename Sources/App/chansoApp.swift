import SwiftUI

@main
struct ChansoApp: App {
    @StateObject private var store = BlockStore()
    @StateObject private var callDirectory = CallDirectoryService()
    @StateObject private var trial = TrialManager()
    @StateObject private var storeKit = StoreService()
    @StateObject private var router = Router()
    @StateObject private var settings = AppSettings()

    init() {
        LanguageManager.apply()
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .id(settings.language)
                .environment(\.locale, LanguageManager.locale)
                .environmentObject(store)
                .environmentObject(callDirectory)
                .environmentObject(trial)
                .environmentObject(storeKit)
                .environmentObject(router)
                .environmentObject(settings)
                .preferredColorScheme(.light)
                .modifier(TextSizeModifier(bigText: settings.bigText))
                .task {
                    await storeKit.load()
                    await callDirectory.refreshStatus()
                }
        }
    }
}

/// Giới hạn Dynamic Type ở AX2; bật "Chữ to hơn nữa" thì cố định ở AX1.
struct TextSizeModifier: ViewModifier {
    var bigText: Bool
    func body(content: Content) -> some View {
        if bigText {
            content.dynamicTypeSize(.accessibility1)
        } else {
            content.dynamicTypeSize(...DynamicTypeSize.accessibility2)
        }
    }
}

/// Tuỳ chọn nhỏ của app.
@MainActor
final class AppSettings: ObservableObject {
    @Published var hasOnboarded: Bool {
        didSet { UserDefaults.standard.set(hasOnboarded, forKey: "chanso.hasOnboarded") }
    }
    @Published var bigText: Bool {
        didSet { UserDefaults.standard.set(bigText, forKey: "chanso.bigText") }
    }
    @Published var language: AppLanguage {
        didSet { LanguageManager.current = language }
    }

    init() {
        hasOnboarded = UserDefaults.standard.bool(forKey: "chanso.hasOnboarded")
        bigText = UserDefaults.standard.bool(forKey: "chanso.bigText")
        language = LanguageManager.current
    }
}

// MARK: - Điều hướng

enum Tab: Hashable { case home, list, settings }

struct ReloadJob: Hashable {
    /// Câu tóm tắt cho màn "Đã chặn xong", ví dụ "1.000 số bắt đầu bằng 0241 234".
    var summary: String
}

enum Route: Hashable {
    case addBlock
    case scanGuide
    case suggestions([OCRNumber])
    case reload(ReloadJob)
    case community
    case share
    case countryPicker
}

@MainActor
final class Router: ObservableObject {
    @Published var tab: Tab = .home
    @Published var homePath = NavigationPath()
    @Published var listPath = NavigationPath()
    @Published var settingsPath = NavigationPath()
    @Published var showPaywall = false

    func push(_ route: Route) {
        switch tab {
        case .home: homePath.append(route)
        case .list: listPath.append(route)
        case .settings: settingsPath.append(route)
        }
    }

    func pop() {
        switch tab {
        case .home: if !homePath.isEmpty { homePath.removeLast() }
        case .list: if !listPath.isEmpty { listPath.removeLast() }
        case .settings: if !settingsPath.isEmpty { settingsPath.removeLast() }
        }
    }

    func popToRoot() {
        homePath = NavigationPath()
        listPath = NavigationPath()
        settingsPath = NavigationPath()
    }

    func go(to tab: Tab) {
        popToRoot()
        self.tab = tab
    }
}
