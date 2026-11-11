import SwiftUI

struct RootView: View {
    @EnvironmentObject private var settings: AppSettings
    @EnvironmentObject private var trial: TrialManager
    @EnvironmentObject private var storeKit: StoreService
    @EnvironmentObject private var router: Router

    private var isLocked: Bool { !storeKit.isPurchased && !trial.isActive }

    @EnvironmentObject private var store: BlockStore

    var body: some View {
        Group {
            if settings.hasOnboarded {
                MainTabView()
            } else {
                WelcomeView()
            }
        }
        .onAppear { storeKit.countryCode = store.country.code }
        .onChange(of: store.country.code) { _, code in storeKit.countryCode = code }
        .onAppear {
            guard Demo.isEnabled else { return }
            Demo.seed(store)
            if let route = Demo.route {
                settings.hasOnboarded = true
                switch route {
                case "welcome": settings.hasOnboarded = false
                case "addBlock": router.push(.addBlock)
                case "scan": router.push(.scanGuide)
                case "suggestions": router.push(.suggestions(Demo.ocrNumbers))
                case "suggestionsBlocked": router.push(.suggestions(Demo.ocrBlockedNumbers))
                case "suggestionsSingles": router.push(.suggestions(Demo.ocrSingleNumbers))
                case "loading", "done": router.push(.reload(ReloadJob(summary: L("\(1_000.formatted()) số bắt đầu bằng 0241 234"))))
                case "community": router.push(.community)
                case "communityDetail":
                    router.push(.community)
                    if let s = Demo.communitySummaries.first { router.push(.communityDetail(s)) }
                case "share": router.push(.community); router.push(.share)
                case "list": router.go(to: .list)
                case "settings": router.go(to: .settings)
                case "paywall": router.showPaywall = true
                case "receipt": storeKit.showDemoReceipt()
                default: break
                }
            }
        }
        // Bấm vào thông báo: mở danh sách cộng đồng tương ứng, hoặc paywall.
        .onReceive(PushService.shared.$pendingTarget.compactMap { $0 }) { target in
            PushService.shared.pendingTarget = nil
            switch target {
            case .paywall:
                if !storeKit.isPurchased { router.showPaywall = true }
            case .list(let id):
                Task { await openCommunityList(id: id) }
            }
        }
        .fullScreenCover(isPresented: Binding(
            get: { settings.hasOnboarded && (isLocked || router.showPaywall || storeKit.justPurchased) },
            set: { if !$0 { router.showPaywall = false } }
        )) {
            PaywallView(canClose: !isLocked)
        }
    }
}

extension RootView {
    /// Mở màn chi tiết một danh sách cộng đồng theo mã (từ thông báo đẩy).
    @MainActor
    func openCommunityList(id: String) async {
        router.go(to: .home)
        router.push(.community)
        let country = store.country.code
        if let lists = try? await CommunityAPI.shared.lists(country: country), let s = lists.first(where: { $0.id == id }) {
            router.push(.communityDetail(s))
        }
    }
}

struct MainTabView: View {
    @EnvironmentObject private var router: Router

    var body: some View {
        ZStack {
            NavigationStack(path: $router.homePath) {
                HomeView().navigationDestination(for: Route.self) { RouteView(route: $0) }
            }
            .opacity(router.tab == .home ? 1 : 0)
            .allowsHitTesting(router.tab == .home)

            NavigationStack(path: $router.listPath) {
                BlockListView().navigationDestination(for: Route.self) { RouteView(route: $0) }
            }
            .opacity(router.tab == .list ? 1 : 0)
            .allowsHitTesting(router.tab == .list)

            NavigationStack(path: $router.settingsPath) {
                SettingsView().navigationDestination(for: Route.self) { RouteView(route: $0) }
            }
            .opacity(router.tab == .settings ? 1 : 0)
            .allowsHitTesting(router.tab == .settings)
        }
    }
}

struct RouteView: View {
    var route: Route

    var body: some View {
        switch route {
        case .addBlock: AddBlockView()
        case .scanGuide: ScanGuideView()
        case .suggestions(let numbers): SuggestionsView(numbers: numbers)
        case .reload(let job): ReloadView(job: job)
        case .community: CommunityView()
        case .communityDetail(let summary): CommunityDetailView(summary: summary)
        case .share: ShareView()
        case .countryPicker: CountryPickerView()
        case .limitTest:
            #if DEBUG
            LimitTestView()
            #else
            EmptyView()
            #endif
        }
    }
}

/// Thanh tab: đúng 3 tab, biểu tượng 30, chữ 15/600.
struct CSTabBar: View {
    @EnvironmentObject private var router: Router

    var body: some View {
        HStack(spacing: 0) {
            tab(.home, icon: "house.fill", title: "Trang chính")
            tab(.list, icon: "list.bullet", title: "Danh sách")
            tab(.settings, icon: "gearshape.fill", title: "Cài đặt")
        }
        .padding(.top, 10)
        .frame(maxWidth: .infinity)
        .background(Color.csCard)
        .overlay(alignment: .top) { Rectangle().fill(Color.csLine).frame(height: 1) }
    }

    private func tab(_ t: Tab, icon: String, title: LocalizedStringKey) -> some View {
        Button {
            if router.tab == t { router.popToRoot() } else { router.go(to: t) }
        } label: {
            VStack(spacing: 4) {
                Image(systemName: icon).font(.system(size: 28, weight: .medium)).frame(height: 30)
                Text(title).font(CSFont.small).lineLimit(1)
            }
            .foregroundStyle(router.tab == t ? Color.csBlue : Color.csTextSecondary)
            .frame(maxWidth: .infinity, minHeight: 56)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(router.tab == t ? .isSelected : [])
    }
}

/// Khung cho 3 màn gốc có thanh tab.
struct TabScreen<Content: View>: View {
    @ViewBuilder var content: () -> Content

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: CSSpacing.cardGap) { content() }
                .padding(.horizontal, CSSpacing.screenPadding)
                .padding(.top, CSSpacing.topToTitle)
                .padding(.bottom, CSSpacing.cardGap)
        }
        .scrollBounceBehavior(.basedOnSize)
        .background(Color.csBackground)
        .safeAreaInset(edge: .bottom, spacing: 0) { CSTabBar() }
        .toolbar(.hidden, for: .navigationBar)
    }
}
