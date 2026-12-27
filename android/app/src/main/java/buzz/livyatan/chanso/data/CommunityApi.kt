package buzz.livyatan.chanso.data

import buzz.livyatan.chanso.BuildConfig
import buzz.livyatan.chanso.i18n.L
import buzz.livyatan.chanso.model.BlockPattern
import buzz.livyatan.chanso.model.CommunityTag
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.Json
import java.io.IOException
import java.net.ConnectException
import java.net.HttpURLConnection
import java.net.SocketTimeoutException
import java.net.URL
import java.net.URLEncoder
import java.net.UnknownHostException

/** Số liệu xác minh của một danh sách hoặc một dãy số. */
@Serializable
data class CommunityStats(
    val reporters: Int = 0,
    val verified: Int = 0,
    val scans: Int = 0,
    val sourceCount: Int = 0,
) {
    val isEmpty: Boolean get() = reporters == 0 && verified == 0 && scans == 0 && sourceCount == 0
}

/** Danh sách cộng đồng trên máy chủ (tóm tắt). Số liệu xác minh nằm cùng cấp với các trường khác. */
@Serializable
data class CommunityListSummary(
    val id: String,
    val name: String,
    val countryCode: String,
    val patternCount: Int = 0,
    val numberCount: Long = 0,
    val userCount: Int = 0,
    val version: Int = 0,
    val updatedAt: String? = null,
    val tags: List<String> = emptyList(),
    val reporters: Int = 0,
    val verified: Int = 0,
    val scans: Int = 0,
    val sourceCount: Int = 0,
) {
    val tagList: List<CommunityTag> get() = CommunityTag.parse(tags)
    val stats: CommunityStats get() = CommunityStats(reporters, verified, scans, sourceCount)
}

@Serializable
data class CommunitySource(val title: String = "", val url: String = "")

/** Nội dung đầy đủ một danh sách. */
@Serializable
data class CommunityListDetail(
    val id: String,
    val name: String,
    val countryCode: String,
    val version: Int = 0,
    val patterns: List<String> = emptyList(),
    val updatedAt: String? = null,
    val tags: List<String> = emptyList(),
    val sources: List<CommunitySource> = emptyList(),
    val reporters: Int = 0,
    val verified: Int = 0,
    val scans: Int = 0,
    val patternStats: Map<String, CommunityStats> = emptyMap(),
) {
    val tagList: List<CommunityTag> get() = CommunityTag.parse(tags)
    /** Theo dãy số đã chuẩn hoá. */
    val normalizedPatternStats: Map<String, CommunityStats>
        get() = patternStats.mapKeys { BlockPattern.normalize(it.key) }
}

@Serializable
data class CommunitySubmission(
    val name: String,
    val countryCode: String,
    val patterns: List<String>,
    val appVersion: String,
    val tags: List<String>,
    /** Nguồn gốc theo từng dãy số: "scan", "manual" hoặc "community". */
    val origins: Map<String, String>,
)

class ApiException(message: String) : IOException(message)

/**
 * Máy chủ Chanso: lấy danh sách đã duyệt theo nước, tải một danh sách, gửi danh sách lên để duyệt.
 * Không gửi bất kỳ thông tin nào về người dùng ngoài mã nước và các số đang chặn.
 * Bản Android gửi lên như bản chưa xác thực (không có App Attest của Apple); máy chủ vẫn nhận.
 */
object CommunityApi {
    private const val BASE = "https://chanso.livyatan.buzz/api/v1"
    private val json = Json { ignoreUnknownKeys = true; coerceInputValues = true; encodeDefaults = true }

    suspend fun lists(country: String): List<CommunityListSummary> =
        json.decodeFromString(ListSerializer(CommunityListSummary.serializer()), get("$BASE/lists?country=${URLEncoder.encode(country, "UTF-8")}"))

    /** `preview = true` chỉ xem nội dung, máy chủ không tính là một lượt tải. */
    suspend fun list(id: String, preview: Boolean = false): CommunityListDetail {
        val path = "$BASE/lists/${URLEncoder.encode(id, "UTF-8")}" + if (preview) "?preview=1" else ""
        return json.decodeFromString(CommunityListDetail.serializer(), get(path))
    }

    suspend fun submit(submission: CommunitySubmission) {
        request("POST", "$BASE/submissions", json.encodeToString(CommunitySubmission.serializer(), submission))
    }

    private suspend fun get(url: String): String = request("GET", url, null)

    private suspend fun request(method: String, url: String, body: String?): String = withContext(Dispatchers.IO) {
        try {
            val conn = URL(url).openConnection() as HttpURLConnection
            conn.requestMethod = method
            conn.connectTimeout = 15_000
            conn.readTimeout = 30_000
            conn.setRequestProperty("Accept", "application/json")
            conn.setRequestProperty("User-Agent", "Chanso-Android/${BuildConfig.VERSION_NAME}")
            if (body != null) {
                conn.doOutput = true
                conn.setRequestProperty("Content-Type", "application/json")
                conn.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
            }
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val text = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
            conn.disconnect()
            if (code !in 200..299) throw ApiException(L("Máy chủ trả lời lỗi (%d). Hãy thử lại sau.", code))
            text
        } catch (e: UnknownHostException) {
            throw ApiException(L("Không có mạng. Hãy kiểm tra Wi-Fi hoặc 4G rồi thử lại."))
        } catch (e: ConnectException) {
            throw ApiException(L("Không có mạng. Hãy kiểm tra Wi-Fi hoặc 4G rồi thử lại."))
        } catch (e: SocketTimeoutException) {
            throw ApiException(L("Không có mạng. Hãy kiểm tra Wi-Fi hoặc 4G rồi thử lại."))
        }
    }
}
