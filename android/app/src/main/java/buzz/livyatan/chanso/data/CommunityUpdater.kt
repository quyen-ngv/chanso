package buzz.livyatan.chanso.data

import android.content.Context
import android.util.Log
import buzz.livyatan.chanso.i18n.parseIso
import buzz.livyatan.chanso.model.BlockPattern
import buzz.livyatan.chanso.model.Country
import buzz.livyatan.chanso.model.InstalledCommunityList
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.sync.Mutex

/**
 * Cài danh sách cộng đồng, và tự cập nhật các danh sách đang dùng khi mở app (DESIGN.md mục 9).
 *
 * Kiểm tra tối đa mỗi 24 giờ, chỉ khi còn quyền chặn (hết dùng thử mà chưa mua thì không nhận cập nhật cộng đồng,
 * DESIGN.md mục 10). Lỗi mạng thì bỏ qua, lần mở sau thử lại; nút "Cập nhật" bằng tay vẫn còn.
 * Mỗi lần tải bản mới, máy chủ tính một lượt tải (`userCount`), như khi bấm tay.
 */
object CommunityUpdater {
    const val INTERVAL = 24 * 3_600_000L
    private const val PREFS = "settings"
    private const val KEY = "communityCheckedAt"
    private val running = Mutex()

    /** Dãy số hợp lệ của một danh sách tải về, đã chuẩn hoá theo quốc gia của danh sách. */
    fun validPatterns(detail: CommunityListDetail, fallback: Country): List<String> {
        val country = Country.byCode(detail.countryCode) ?: fallback
        return detail.patterns.filter { BlockPattern.validate(it, country) == null }.map { BlockPattern.normalize(it) }
    }

    /** Cài (hoặc thay) danh sách vào kho. Có hiệu lực ngay với dịch vụ chặn. */
    fun install(detail: CommunityListDetail) {
        BlockStore.install(
            InstalledCommunityList(
                id = detail.id,
                name = detail.name,
                countryCode = detail.countryCode,
                version = detail.version,
                patterns = validPatterns(detail, BlockStore.country),
                updatedAt = parseIso(detail.updatedAt).takeIf { it > 0 } ?: System.currentTimeMillis(),
            )
        )
    }

    /** Đã tới lúc kiểm tra chưa. */
    fun isDue(lastCheck: Long, now: Long, accessActive: Boolean, hasLists: Boolean): Boolean =
        accessActive && hasLists && now - lastCheck >= INTERVAL

    /** Danh sách đang dùng có bản mới hơn trên máy chủ. Danh sách không còn trên máy chủ thì giữ nguyên. */
    fun outdated(installed: List<InstalledCommunityList>, remoteVersions: Map<String, Int>): List<InstalledCommunityList> =
        installed.filter { it.autoUpdate && (remoteVersions[it.id] ?: Int.MIN_VALUE) > it.version }

    /** Gọi khi mở app hoặc quay lại app. Trả về số danh sách đã cập nhật. */
    suspend fun refreshIfDue(context: Context): Int {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val now = System.currentTimeMillis()
        val installed = BlockStore.data.value.communityLists
        if (!isDue(prefs.getLong(KEY, 0L), now, Access.isActive(), installed.isNotEmpty())) return 0
        if (!running.tryLock()) return 0
        try {
            val remote = installed.map { it.countryCode }.distinct()
                .flatMap { CommunityApi.lists(it) }
                .associate { it.id to it.version }
            val stale = outdated(installed, remote)
            for (list in stale) install(CommunityApi.list(list.id))
            prefs.edit().putLong(KEY, now).apply()
            if (stale.isNotEmpty()) Log.i("Chanso", "Đã tự cập nhật ${stale.size} danh sách cộng đồng")
            return stale.size
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.w("Chanso", "Chưa tự cập nhật được danh sách cộng đồng: ${e.message}")
            return 0
        } finally {
            running.unlock()
        }
    }
}
