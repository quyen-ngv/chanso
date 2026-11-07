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
    @Published private(set) var isBusy = false
    @Published var lastError: String?
    /// Giờ lần gần nhất hỏi App Store, và cửa hàng (quốc gia) StoreKit đang dùng, để thấy rõ app có gọi hay không.
    @Published private(set) var lastAttempt: Date?
    @Published private(set) var storefront: String?
    @Published private(set) var isLoadingProduct = false

    private var updates: Task<Void, Never>?

    init() {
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
        isLoadingProduct = true
        defer { isLoadingProduct = false; lastAttempt = Date() }
        if let sf = await Storefront.current { storefront = sf.countryCode }
        do {
            let products = try await Product.products(for: [Self.productID])
            product = products.first
            if product == nil {
                lastError = L("App Store chưa trả về sản phẩm \(Self.productID). Thường do hợp đồng Paid Apps chưa ký trên App Store Connect, hoặc sản phẩm mới tạo chưa đồng bộ.")
            } else {
                lastError = nil
            }
        } catch {
            lastError = L("Lỗi StoreKit: \(error.localizedDescription)")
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
        guard let product else {
            await load()
            if self.product == nil { lastError = L("Chưa kết nối được App Store. Hãy thử lại sau."); return }
            await purchase(); return
        }
        isBusy = true
        defer { isBusy = false }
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
        isBusy = true
        defer { isBusy = false }
        do {
            try await AppStore.sync()
            await refreshEntitlements()
            if !isPurchased { lastError = L("Không thấy giao dịch mua nào trên tài khoản Apple này.") }
        } catch {
            lastError = error.localizedDescription
        }
    }
}
