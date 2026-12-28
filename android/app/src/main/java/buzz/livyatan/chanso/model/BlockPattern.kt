package buzz.livyatan.chanso.model

import kotlinx.serialization.Serializable
import java.util.UUID

/**
 * Một mục trong danh sách chặn: một số cụ thể hoặc một dãy số có `x` là chữ số bất kỳ.
 * `raw` chỉ gồm chữ số và `x`, không có khoảng trắng, đúng như người dùng gõ (kể cả số 0 đầu).
 *
 * Khác bản iOS: Android không cần mở rộng dãy thành từng số. Khi có cuộc gọi, dịch vụ chặn
 * so thẳng số gọi đến với dãy (`matchesE164`), nên không có giới hạn tổng số chặn được.
 */
@Serializable
data class BlockPattern(
    val id: String = UUID.randomUUID().toString(),
    val raw: String,
    val countryCode: String,
    /** "manual", "suggestion" hoặc "community:<id danh sách>". */
    val source: String = SOURCE_MANUAL,
    val createdAt: Long = System.currentTimeMillis(),
) {
    val isPattern: Boolean get() = 'x' in raw
    val wildcardCount: Int get() = raw.count { it == 'x' }

    /** Số lượng số cụ thể mà mục này đại diện. */
    val expandedCount: Long get() {
        var n = 1L
        repeat(wildcardCount) { n *= 10 }
        return n
    }

    val country: Country get() = Country.byCode(countryCode) ?: Country.VIETNAM

    /** Dạng hiển thị, ví dụ "0241 234 xxx". */
    val display: String get() = country.format(raw)

    /** Phần số đầu đã tách nhóm, ví dụ "0241 234" của "0241 234 xxx". */
    val displayPrefix: String get() = display.replace("x", "").trim()

    /** Dạng quốc tế có x, ví dụ "84241234xxx", để so với số gọi đến. */
    val e164Pattern: String get() = country.e164Digits(raw)

    val communityListId: String? get() = source.removePrefix(COMMUNITY_PREFIX).takeIf { source.startsWith(COMMUNITY_PREFIX) }

    /** Một số cụ thể có khớp dãy này không (so trên dạng gõ, cùng quốc gia). */
    fun matches(typed: String): Boolean {
        val t = normalize(typed)
        if (t.length != raw.length) return false
        for (i in raw.indices) if (raw[i] != 'x' && raw[i] != t[i]) return false
        return true
    }

    sealed class ValidationError {
        data object Empty : ValidationError()
        data object BadCharacters : ValidationError()
        data object TooManyWildcards : ValidationError()
        data class BadLength(val allowed: IntRange) : ValidationError()
    }

    companion object {
        const val SOURCE_MANUAL = "manual"
        const val SOURCE_SUGGESTION = "suggestion"
        const val COMMUNITY_PREFIX = "community:"

        /** Nhiều nhất 7 chữ x trong một dãy (10.000.000 số). */
        const val MAX_WILDCARDS = 7

        fun create(raw: String, countryCode: String, source: String = SOURCE_MANUAL) =
            BlockPattern(raw = normalize(raw), countryCode = countryCode, source = source)

        /** Bỏ khoảng trắng, dấu chấm, gạch; đổi chữ X, dấu sao, dấu thăng, dấu hỏi thành x; bỏ dấu +. */
        fun normalize(input: String): String {
            val s = input.lowercase()
                .replace("*", "x").replace("#", "x").replace("?", "x")
                .filter { it.isDigit() || it == 'x' || it == '+' }
            return s.removePrefix("+").filter { it.isDigit() || it == 'x' }
        }

        /** Kiểm tra mục theo quốc gia. Trả về lỗi đầu tiên gặp. */
        fun validate(raw: String, country: Country): ValidationError? {
            val s = normalize(raw)
            if (s.isEmpty()) return ValidationError.Empty
            if (!s.all { it.isDigit() || it == 'x' }) return ValidationError.BadCharacters
            if (s.count { it == 'x' } > MAX_WILDCARDS) return ValidationError.TooManyWildcards
            if (s.length !in country.typedLengths) return ValidationError.BadLength(country.typedLengths)
            return null
        }

        /** So số quốc tế (chỉ chữ số) với một dãy quốc tế có x. */
        fun matchesE164(pattern: String, number: String): Boolean {
            if (pattern.length != number.length) return false
            for (i in pattern.indices) if (pattern[i] != 'x' && pattern[i] != number[i]) return false
            return true
        }
    }
}

/** Danh sách cộng đồng đã tải về và đang dùng. */
@Serializable
data class InstalledCommunityList(
    val id: String,
    val name: String,
    val countryCode: String,
    val version: Int,
    val patterns: List<String>,
    val updatedAt: Long,
    val autoUpdate: Boolean = true,
)

/** Toàn bộ dữ liệu app lưu trong filesDir/store.json. */
@Serializable
data class BlockData(
    val patterns: List<BlockPattern> = emptyList(),
    val communityLists: List<InstalledCommunityList> = emptyList(),
    val countryCode: String = Country.VIETNAM.code,
    /** Chặn mọi cuộc gọi có mã nước khác nước đang chọn. */
    val blockInternational: Boolean = false,
    /** Chặn cuộc gọi không hiện số. */
    val blockHidden: Boolean = false,
    /** Số không có trong danh bạ và không nằm trong danh sách chặn: vẫn nhận cuộc gọi nhưng không đổ chuông. */
    val silenceUnknown: Boolean = false,
    /** Số luôn cho gọi (dạng quốc tế không dấu +): qua được mọi quy tắc chặn và tắt chuông. */
    val allowList: List<String> = emptyList(),
    /** Giờ yên tĩnh: trong khung giờ này số lạ không đổ chuông. Giờ tính bằng phút từ 0 giờ; qua đêm thì bắt đầu lớn hơn kết thúc. */
    val quietHours: Boolean = false,
    val quietStart: Int = 21 * 60,
    val quietEnd: Int = 7 * 60,
    /** Số lạ vừa bị tắt chuông mà gọi lại trong `repeatMinutes` phút thì cho đổ chuông (việc gấp thường gọi lại ngay). */
    val repeatRings: Boolean = true,
    val repeatMinutes: Int = 5,
) {
    /** Mọi mục có hiệu lực: của người dùng cộng các danh sách cộng đồng. */
    val allPatterns: List<BlockPattern>
        get() = patterns + communityLists.flatMap { list ->
            list.patterns.map { raw ->
                BlockPattern(id = "${list.id}/$raw", raw = raw, countryCode = list.countryCode,
                    source = BlockPattern.COMMUNITY_PREFIX + list.id, createdAt = list.updatedAt)
            }
        }

    /** Tổng số đang chặn (cận trên, chưa bỏ trùng). */
    val totalExpandedCount: Long get() = allPatterns.sumOf { it.expandedCount }
}
