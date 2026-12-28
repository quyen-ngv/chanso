package buzz.livyatan.chanso.data

import android.content.Context
import android.telephony.TelephonyManager
import android.util.Log
import buzz.livyatan.chanso.i18n.L
import buzz.livyatan.chanso.model.BlockData
import buzz.livyatan.chanso.model.BlockPattern
import buzz.livyatan.chanso.model.Country
import buzz.livyatan.chanso.model.InstalledCommunityList
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.serialization.json.Json
import java.io.File
import java.util.Locale

/** Lỗi khi thêm số; `message` đã dịch, hiện thẳng cho người dùng. */
class StoreException(message: String) : Exception(message) {
    companion object {
        fun invalid(e: BlockPattern.ValidationError) = StoreException(
            when (e) {
                BlockPattern.ValidationError.Empty -> L("Bạn chưa gõ số.")
                BlockPattern.ValidationError.BadCharacters -> L("Chỉ gõ chữ số và x.")
                BlockPattern.ValidationError.TooManyWildcards -> L("Nhiều nhất 7 chữ x. Hãy gõ thêm số đầu.")
                is BlockPattern.ValidationError.BadLength ->
                    L("Số phải dài từ %d đến %d chữ số.", e.allowed.first, e.allowed.last)
            }
        )
    }
}

class DuplicateException : Exception() {
    override val message: String get() = L("Số này đã có trong danh sách chặn.")
}

/**
 * Nguồn dữ liệu duy nhất của app: dãy số, số, danh sách cộng đồng, quốc gia.
 * Dịch vụ chặn cuộc gọi chạy cùng tiến trình nên đọc thẳng `data` ở đây; ghi xuống đĩa mỗi lần đổi.
 */
object BlockStore {
    private const val TAG = "Chanso"
    private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }
    private lateinit var file: File

    private val _data = MutableStateFlow(BlockData())
    val data: StateFlow<BlockData> = _data.asStateFlow()

    /** Dãy số quốc tế đã tính sẵn cho dịch vụ chặn: (dãy có x, mục gốc). */
    @Volatile
    private var e164Index: List<Pair<String, BlockPattern>> = emptyList()

    fun init(context: Context) {
        file = File(context.filesDir, "store.json")
        val loaded = runCatching { json.decodeFromString(BlockData.serializer(), file.readText()) }.getOrNull()
        _data.value = loaded ?: BlockData(countryCode = defaultCountry(context).code)
        rebuildIndex()
    }

    /** Quốc gia lần đầu mở: theo SIM, rồi theo mạng, rồi theo cài đặt vùng của máy. */
    private fun defaultCountry(context: Context): Country {
        val tm = context.getSystemService(TelephonyManager::class.java)
        val region = listOf(tm?.simCountryIso, tm?.networkCountryIso, Locale.getDefault().country)
            .firstOrNull { !it.isNullOrBlank() }
        return Country.forRegion(region?.uppercase())
    }

    val country: Country get() = Country.byCode(_data.value.countryCode) ?: Country.VIETNAM

    fun add(raw: String, source: String = BlockPattern.SOURCE_MANUAL): BlockPattern {
        val c = country
        BlockPattern.validate(raw, c)?.let { throw StoreException.invalid(it) }
        val pattern = BlockPattern.create(raw, c.code, source)
        if (_data.value.patterns.any { it.raw == pattern.raw }) throw DuplicateException()
        update { it.copy(patterns = listOf(pattern) + it.patterns) }
        return pattern
    }

    fun remove(id: String) = update { d -> d.copy(patterns = d.patterns.filterNot { it.id == id }) }

    fun setCountry(country: Country) {
        if (country.code == _data.value.countryCode) return
        update { it.copy(countryCode = country.code) }
    }

    /** Đã có mục nào chặn số này chưa (số cụ thể hoặc dãy bao trùm). */
    fun isBlocked(typed: String): Boolean = _data.value.allPatterns.any { it.matches(typed) }

    fun install(list: InstalledCommunityList) = update { d ->
        d.copy(communityLists = listOf(list) + d.communityLists.filterNot { it.id == list.id })
    }

    fun removeCommunity(id: String) = update { d -> d.copy(communityLists = d.communityLists.filterNot { it.id == id }) }

    fun installedList(id: String): InstalledCommunityList? = _data.value.communityLists.firstOrNull { it.id == id }

    fun setBlockInternational(on: Boolean) = update { it.copy(blockInternational = on) }

    fun setBlockHidden(on: Boolean) = update { it.copy(blockHidden = on) }

    fun setSilenceUnknown(on: Boolean) = update { it.copy(silenceUnknown = on) }

    /** Lý do chặn một cuộc gọi đến, hoặc null nếu cho qua. Xem CallMatcher. */
    fun check(number: String?, hidden: Boolean, now: Long = System.currentTimeMillis()): BlockReason? {
        val d = _data.value
        val c = country
        val cal = java.util.Calendar.getInstance().apply { timeInMillis = now }
        val minute = cal.get(java.util.Calendar.HOUR_OF_DAY) * 60 + cal.get(java.util.Calendar.MINUTE)
        return CallMatcher.check(number, hidden, d, c, e164Index, minute) { e164 ->
            val since = now - d.repeatMinutes * 60_000L
            BlockLog.calls.value.any { it.at >= since && it.reason == BlockReason.Unknown.code && CallMatcher.toE164(it.number, c) == e164 }
        }
    }

    fun setQuietHours(on: Boolean) = update { it.copy(quietHours = on) }

    fun setQuietTimes(start: Int, end: Int) = update { it.copy(quietStart = start, quietEnd = end) }

    fun setRepeatRings(on: Boolean) = update { it.copy(repeatRings = on) }

    fun setRepeatMinutes(minutes: Int) = update { it.copy(repeatMinutes = minutes) }

    /** Thêm số vào danh sách luôn cho gọi. Trả về false nếu không đọc được số. */
    fun allow(number: String): Boolean {
        val e164 = CallMatcher.toE164(number, country) ?: return false
        update { if (e164 in it.allowList) it else it.copy(allowList = listOf(e164) + it.allowList) }
        return true
    }

    fun removeAllowed(e164: String) = update { it.copy(allowList = it.allowList - e164) }

    fun isAllowed(number: String): Boolean = CallMatcher.toE164(number, country)?.let { it in _data.value.allowList } == true

    private fun update(change: (BlockData) -> BlockData) {
        synchronized(this) {
            _data.value = change(_data.value)
            rebuildIndex()
            persist()
        }
    }

    private fun rebuildIndex() {
        e164Index = _data.value.allPatterns.map { it.e164Pattern to it }
    }

    private fun persist() {
        runCatching {
            val tmp = File(file.parentFile, file.name + ".tmp")
            tmp.writeText(json.encodeToString(BlockData.serializer(), _data.value))
            if (!tmp.renameTo(file)) {
                file.delete()
                tmp.renameTo(file)
            }
        }.onFailure { Log.e(TAG, "Không lưu được store", it) }
    }
}
