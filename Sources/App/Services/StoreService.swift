import Foundation
import StoreKit
import Combine

/// Mua một lần (non-consumable) qua StoreKit 2.
@MainActor
final class StoreService: ObservableObject {
    static let productID = "buzz.livyatan.chanso.full"
    private static let purchasedKey = "chanso.purchased"

    @Published private(set) var product: Product?
    @Published private(set) var isPurchased: Bool = UserDefaults.standard.bool(forKey: StoreService.purchasedKey)
    enum Action { case purchase, restore }
    /// Việc đang chạy, để hiện vòng xoay đúng nút. Mua/khôi phục phải chờ App Store vài giây.
    @Published private(set) var busyAction: Action?
    var isBusy: Bool { busyAction != nil }
    @Published var lastError: String?

    private var updates: Task<Void, Never>?

    init() {
        if Demo.isEnabled { busyAction = Demo.busy == "purchase" ? .purchase : Demo.busy == "restore" ? .restore : nil }
        updates = Task { [weak self] in
            for await result in Transaction.updates {
                if case .verified(let t) = result {
                    await t.finish()
                    await self?.refreshEntitlements()
                }
            }
        }
    }

    deinit { updates?.cancel() }

    func load() async {
        do {
            product = try await Product.products(for: [Self.productID]).first
        } catch {
            lastError = error.localizedDescription
        }
        await refreshEntitlements()
    }

    func refreshEntitlements() async {
        var owned = false
        for await result in Transaction.currentEntitlements {
            if case .verified(let t) = result, t.productID == Self.productID, t.revocationDate == nil {
                owned = true
            }
        }
        if owned != isPurchased {
            isPurchased = owned
            UserDefaults.standard.set(owned, forKey: Self.purchasedKey)
        }
    }

    /// Nước đang chọn trong app, để chọn giá dự phòng khi chưa tải được giá thật từ App Store.
    @Published var countryCode: String = Locale.current.region?.identifier ?? "VN"

    /// Giá hiển thị theo cửa hàng của người dùng; chưa tải được thì hiện giá dự phòng theo nước.
    var displayPrice: String { product?.displayPrice ?? (countryCode == "VN" ? "130.000₫" : "$4.99") }

    func purchase() async {
        guard !isBusy else { return }
        busyAction = .purchase
        defer { busyAction = nil }
        lastError = nil
        if product == nil { await load() }
        guard let product else { lastError = L("Chưa kết nối được App Store. Hãy thử lại sau."); return }
        do {
            let result = try await product.purchase()
            switch result {
            case .success(let verification):
                if case .verified(let t) = verification {
                    await t.finish()
                    isPurchased = true
                    UserDefaults.standard.set(true, forKey: Self.purchasedKey)
                }
            case .userCancelled, .pending: break
            @unknown default: break
            }
        } catch {
            lastError = error.localizedDescription
        }
    }

    func restore() async {
        guard !isBusy else { return }
        busyAction = .restore
        defer { busyAction = nil }
        lastError = nil
        do {
            try await AppStore.sync()
            await refreshEntitlements()
            if !isPurchased { lastError = L("Không thấy giao dịch mua nào trên tài khoản Apple này.") }
        } catch {
            lastError = error.localizedDescription
        }
    }
}
