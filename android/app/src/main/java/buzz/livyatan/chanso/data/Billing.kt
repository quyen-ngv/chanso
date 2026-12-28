package buzz.livyatan.chanso.data

import android.app.Activity
import android.content.Context
import android.content.SharedPreferences
import buzz.livyatan.chanso.i18n.L
import com.android.billingclient.api.AcknowledgePurchaseParams
import com.android.billingclient.api.BillingClient
import com.android.billingclient.api.BillingClientStateListener
import com.android.billingclient.api.BillingFlowParams
import com.android.billingclient.api.BillingResult
import com.android.billingclient.api.PendingPurchasesParams
import com.android.billingclient.api.ProductDetails
import com.android.billingclient.api.Purchase
import com.android.billingclient.api.PurchasesUpdatedListener
import com.android.billingclient.api.QueryProductDetailsParams
import com.android.billingclient.api.QueryPurchasesParams
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlin.coroutines.resume

/**
 * Mua một lần (sản phẩm không tiêu hao) qua Google Play Billing.
 * Mã sản phẩm giống bản iOS; phải tạo sản phẩm này trong Play Console thì mới mua được.
 */
object Billing {
    const val PRODUCT_ID = "com.onion.chanso.full"

    enum class Action { PURCHASE, RESTORE }

    data class Receipt(val productName: String, val price: String, val date: Long, val orderId: String)

    private lateinit var prefs: SharedPreferences
    private lateinit var client: BillingClient
    private var product: ProductDetails? = null
    private var pendingPurchase: CompletableDeferred<BillingResult>? = null

    private val _isPurchased = MutableStateFlow(false)
    val isPurchased: StateFlow<Boolean> = _isPurchased.asStateFlow()

    val busy = MutableStateFlow<Action?>(null)
    val lastError = MutableStateFlow<String?>(null)
    val receipt = MutableStateFlow<Receipt?>(null)
    /** Vừa mua xong trong lần mở app này: màn mua chuyển sang biên nhận thay vì đóng im lặng. */
    val justPurchased = MutableStateFlow(false)
    private val _price = MutableStateFlow<String?>(null)
    val price: StateFlow<String?> = _price.asStateFlow()

    /** Nước đang chọn, để chọn giá dự phòng khi chưa tải được giá thật từ Google Play. */
    var countryCode: String = "VN"

    val displayPrice: String get() = _price.value ?: if (countryCode == "VN") "130.000₫" else "$4.99"

    private val listener = PurchasesUpdatedListener { result, purchases ->
        if (result.responseCode == BillingClient.BillingResponseCode.OK && purchases != null) {
            purchases.forEach { handle(it, fresh = true) }
        }
        pendingPurchase?.complete(result)
    }

    fun init(context: Context) {
        prefs = context.getSharedPreferences("billing", Context.MODE_PRIVATE)
        _isPurchased.value = prefs.getBoolean("purchased", false)
        client = BillingClient.newBuilder(context.applicationContext)
            .setListener(listener)
            .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
            .build()
    }

    private suspend fun connect(): Boolean {
        if (client.isReady) return true
        return suspendCancellableCoroutine { cont ->
            client.startConnection(object : BillingClientStateListener {
                override fun onBillingSetupFinished(result: BillingResult) {
                    if (cont.isActive) cont.resume(result.responseCode == BillingClient.BillingResponseCode.OK)
                }
                override fun onBillingServiceDisconnected() {
                    if (cont.isActive) cont.resume(false)
                }
            })
        }
    }

    /** Tải giá và trạng thái đã mua. Gọi khi mở app và khi quay lại app. */
    suspend fun load() {
        if (!connect()) return
        if (product == null) {
            val params = QueryProductDetailsParams.newBuilder().setProductList(listOf(
                QueryProductDetailsParams.Product.newBuilder()
                    .setProductId(PRODUCT_ID)
                    .setProductType(BillingClient.ProductType.INAPP)
                    .build()
            )).build()
            product = suspendCancellableCoroutine { cont ->
                client.queryProductDetailsAsync(params) { _, result ->
                    if (cont.isActive) cont.resume(result.productDetailsList.firstOrNull())
                }
            }
            _price.value = product?.oneTimePurchaseOfferDetails?.formattedPrice
        }
        refreshEntitlements()
    }

    /** Hỏi Google Play các giao dịch hiện có; trả về true nếu tìm thấy bản đầy đủ. */
    suspend fun refreshEntitlements(): Boolean {
        if (!connect()) return _isPurchased.value
        val purchases: List<Purchase> = suspendCancellableCoroutine<List<Purchase>?> { cont ->
            client.queryPurchasesAsync(
                QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.INAPP).build()
            ) { result, list ->
                if (cont.isActive) cont.resume(if (result.responseCode == BillingClient.BillingResponseCode.OK) list else null)
            }
        } ?: return _isPurchased.value // Hỏi Google Play bị lỗi: giữ trạng thái cũ, không khoá nhầm người đã mua.
        val owned = purchases.filter { PRODUCT_ID in it.products && it.purchaseState == Purchase.PurchaseState.PURCHASED }
        owned.forEach { handle(it, fresh = false) }
        setPurchased(owned.isNotEmpty())
        return owned.isNotEmpty()
    }

    private fun handle(purchase: Purchase, fresh: Boolean) {
        if (PRODUCT_ID !in purchase.products) return
        when (purchase.purchaseState) {
            Purchase.PurchaseState.PURCHASED -> {
                receipt.value = Receipt(
                    productName = product?.name ?: L("Chanso bản đầy đủ"),
                    price = displayPrice,
                    date = purchase.purchaseTime,
                    orderId = purchase.orderId ?: purchase.purchaseToken.take(16),
                )
                setPurchased(true)
                if (fresh) justPurchased.value = true
                if (!purchase.isAcknowledged) {
                    // Không xác nhận trong 3 ngày thì Google Play tự hoàn tiền.
                    client.acknowledgePurchase(
                        AcknowledgePurchaseParams.newBuilder().setPurchaseToken(purchase.purchaseToken).build()
                    ) { }
                }
            }
            Purchase.PurchaseState.PENDING ->
                lastError.value = L("Giao dịch đang chờ thanh toán. Khi xong, bản đầy đủ sẽ tự mở khoá.")
            else -> Unit
        }
    }

    private fun setPurchased(value: Boolean) {
        if (_isPurchased.value != value) {
            _isPurchased.value = value
            prefs.edit().putBoolean("purchased", value).apply()
        }
    }

    suspend fun purchase(activity: Activity) {
        if (busy.value != null) return
        busy.value = Action.PURCHASE
        lastError.value = null
        try {
            if (product == null) load()
            val p = product
            if (p == null) {
                lastError.value = L("Chưa kết nối được Google Play. Hãy thử lại sau.")
                return
            }
            val params = BillingFlowParams.newBuilder().setProductDetailsParamsList(listOf(
                BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(p).build()
            )).build()
            val deferred = CompletableDeferred<BillingResult>()
            pendingPurchase = deferred
            val launch = client.launchBillingFlow(activity, params)
            if (launch.responseCode != BillingClient.BillingResponseCode.OK) {
                pendingPurchase = null
                if (launch.responseCode == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED) {
                    refreshEntitlements()
                } else {
                    lastError.value = describe(launch)
                }
                return
            }
            val result = deferred.await()
            pendingPurchase = null
            when (result.responseCode) {
                BillingClient.BillingResponseCode.OK, BillingClient.BillingResponseCode.USER_CANCELED -> Unit
                BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED -> refreshEntitlements()
                else -> lastError.value = describe(result)
            }
        } finally {
            busy.value = null
        }
    }

    suspend fun restore() {
        if (busy.value != null) return
        busy.value = Action.RESTORE
        lastError.value = null
        try {
            if (!connect()) {
                lastError.value = L("Chưa kết nối được Google Play. Hãy thử lại sau.")
            } else if (!refreshEntitlements()) {
                lastError.value = L("Không thấy giao dịch mua nào trên tài khoản Google này.")
            }
        } finally {
            busy.value = null
        }
    }

    private fun describe(result: BillingResult): String = when (result.responseCode) {
        BillingClient.BillingResponseCode.SERVICE_UNAVAILABLE,
        BillingClient.BillingResponseCode.SERVICE_DISCONNECTED,
        BillingClient.BillingResponseCode.NETWORK_ERROR -> L("Không có mạng. Hãy kiểm tra Wi-Fi hoặc 4G rồi thử lại.")
        BillingClient.BillingResponseCode.BILLING_UNAVAILABLE ->
            L("Máy này chưa mua được qua Google Play. Hãy đăng nhập Google Play rồi thử lại.")
        BillingClient.BillingResponseCode.ITEM_UNAVAILABLE -> L("Chưa kết nối được Google Play. Hãy thử lại sau.")
        else -> result.debugMessage.ifBlank { L("Chưa mua được. Hãy thử lại sau.") }
    }
}
