import SwiftUI

@main
struct ChansoApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate
    @StateObject private var store = BlockStore()
    @StateObject private var callDirectory = CallDirectoryService()
    @StateObject private var trial = TrialManager()
    @StateObject private var storeKit = StoreService()
    @StateObject private var router = Router()
    @StateObject private var settings = AppSettings()
    @StateObject private var gate = BlockingGate()
    @Environment(\.scenePhase) private var scenePhase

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
                .environmentObject(gate)
                .preferredColorScheme(.light)
                .dynamicTypeSize(...DynamicTypeSize.accessibility2)
                .task {
                    await storeKit.load()
                    await callDirectory.refreshStatus()
                    await syncAccess()
                }
                .onChange(of: storeKit.isPurchased) { _, _ in Task { await syncAccess() } }
                .onChange(of: scenePhase) { _, phase in
                    guard phase == .active else { return }
                    Task {
                        await storeKit.refreshEntitlements()
                        await syncAccess()
                    }
                }
        }
        // Lớp 2 của BlockingGate: iOS gọi khi cho app chạy nền sau lúc hết dùng thử.
        .backgroundTask(.appRefresh(BlockingGate.refreshTaskID)) {
            await BlockingGate.backgroundCheck()
        }
    }

    /// Hết dùng thử mà chưa mua thì tạm ngưng chặn, mua thì bật lại (BlockingGate).
    private func syncAccess() async {
        await gate.sync(purchased: storeKit.isPurchased, trialEnd: trial.endDate, callDirectory: callDirectory)
        // Thông báo đẩy: gửi token cùng trạng thái mới nhất (hạn dùng thử, đã mua, nước, danh sách đang cài).
        let push = PushService.shared
        push.trialEnd = trial.endDate
        push.purchased = storeKit.isPurchased
        push.countryCode = store.country.code
        push.installedListIDs = store.data.communityLists.map(\.id)
        await push.refreshStatus()
        await push.sync()
    }
}

/// Tuỳ chọn nhỏ của app.
@MainActor
final class AppSettings: ObservableObject {
    @Published var hasOnboarded: Bool {
        didSet { UserDefaults.standard.set(hasOnboarded, forKey: "chanso.hasOnboarded") }
    }
    @Published var language: AppLanguage {
        didSet { LanguageManager.current = language }
    }

    init() {
        hasOnboarded = UserDefaults.standard.bool(forKey: "chanso.hasOnboarded")
        language = LanguageManager.current
    }
}

// MARK: - Điều hướng

enum Tab: Hashable { case home, list, settings }

struct ReloadJob: Hashable {
    /// Câu tóm tắt cho màn "Đã chặn xong", ví dụ "1.000 số bắt đầu bằng 0241 234".
    var summary: String
    /// Đúng khi là bỏ chặn hoặc gỡ danh sách: màn xong đổi lời.
    var isRemoval: Bool = false
}

enum Route: Hashable {
    case addBlock
    case scanGuide
    case suggestions([OCRNumber])
    case reload(ReloadJob)
    case community
    case communityDetail(CommunityListSummary)
    case share
    case countryPicker
    case limitTest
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
