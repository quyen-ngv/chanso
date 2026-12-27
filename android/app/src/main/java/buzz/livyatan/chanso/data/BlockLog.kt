package buzz.livyatan.chanso.data

import android.content.Context
import android.util.Log
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.serialization.Serializable
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.Json
import java.io.File

/**
 * Một cuộc gọi Chanso đã từ chối. `number` là số như Android đưa (rỗng nếu số ẩn),
 * `reason` là `BlockReason.code`, `countryCode` là nước đang chọn lúc chặn (để hiện số đúng cách tách nhóm).
 */
@Serializable
data class BlockedCall(val number: String, val reason: String, val countryCode: String, val at: Long)

/**
 * Nhật ký cuộc gọi đã chặn, mới nhất trước, tối đa `MAX` mục. Lưu ở filesDir/blocked.json, chỉ trên máy này:
 * tệp không có trong quy tắc sao lưu (res/xml/data_extraction_rules.xml) và không gửi đi đâu.
 * Dịch vụ chặn ghi từ luồng của nó, giao diện đọc qua `calls`.
 */
object BlockLog {
    const val MAX = 500
    const val WEEK = 7 * 86_400_000L

    private val json = Json { ignoreUnknownKeys = true }
    private val serializer = ListSerializer(BlockedCall.serializer())
    private lateinit var file: File

    private val _calls = MutableStateFlow<List<BlockedCall>>(emptyList())
    val calls: StateFlow<List<BlockedCall>> = _calls.asStateFlow()

    fun init(context: Context) {
        file = File(context.filesDir, "blocked.json")
        _calls.value = runCatching { json.decodeFromString(serializer, file.readText()) }.getOrDefault(emptyList())
    }

    fun add(call: BlockedCall) = synchronized(this) {
        _calls.value = append(_calls.value, call)
        persist()
    }

    fun clear() = synchronized(this) {
        _calls.value = emptyList()
        persist()
    }

    /** Thêm vào đầu, cắt ở `max` mục. */
    fun append(list: List<BlockedCall>, call: BlockedCall, max: Int = MAX): List<BlockedCall> =
        (listOf(call) + list).take(max)

    /** Số cuộc gọi bị chặn từ `since` (mili giây) trở đi. */
    fun countSince(list: List<BlockedCall>, since: Long): Int = list.count { it.at >= since }

    private fun persist() {
        runCatching {
            val tmp = File(file.parentFile, file.name + ".tmp")
            tmp.writeText(json.encodeToString(serializer, _calls.value))
            if (!tmp.renameTo(file)) {
                file.delete()
                tmp.renameTo(file)
            }
        }.onFailure { Log.e("Chanso", "Không lưu được nhật ký đã chặn", it) }
    }
}
