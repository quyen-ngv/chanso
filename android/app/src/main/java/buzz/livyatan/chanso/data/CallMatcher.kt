package buzz.livyatan.chanso.data

import buzz.livyatan.chanso.model.BlockData
import buzz.livyatan.chanso.model.BlockPattern
import buzz.livyatan.chanso.model.Country

/** Vì sao một cuộc gọi bị chặn. `code` là dạng lưu trong nhật ký đã chặn. */
sealed interface BlockReason {
    val code: String

    data class Pattern(val pattern: BlockPattern) : BlockReason {
        override val code: String get() = pattern.raw
    }

    data object International : BlockReason {
        override val code = "international"
    }

    data object Hidden : BlockReason {
        override val code = "hidden"
    }

    /**
     * Số lạ khi bật "Chỉ người quen mới đổ chuông": không từ chối, chỉ tắt chuông, để cuộc gọi thật
     * (bác sĩ, giao hàng) vẫn hiện là cuộc gọi nhỡ. Android chỉ đưa số ngoài danh bạ cho app nên không cần đọc danh bạ.
     */
    data object Unknown : BlockReason {
        override val code = "unknown"
    }
}

/** Quyết định chặn một cuộc gọi đến. Không đụng tới Android để thử được trên JVM. */
object CallMatcher {
    /**
     * Số như Android đưa ("+84…", "0…", "84…", "0084…") sang chuỗi chữ số quốc tế không dấu +.
     * Số không có mã nước được hiểu theo quốc gia đang chọn.
     */
    fun toE164(number: String, country: Country): String? {
        val trimmed = number.trim()
        val digits = trimmed.filter { it.isDigit() }
        if (digits.isEmpty()) return null
        val trunk = country.trunkPrefix
        return when {
            trimmed.startsWith("+") -> digits
            digits.startsWith("00") -> digits.substring(2)
            // Nước có số đầu nội địa (VN: 0): số bắt đầu bằng số đó là số nội địa.
            trunk != null && digits.startsWith(trunk) -> country.e164Digits(digits)
            // Mã nước mà thiếu dấu +, ví dụ "84912345678".
            digits.startsWith(country.dialCode) && (trunk != null || digits.length !in country.typedLengths) -> digits
            else -> country.e164Digits(digits)
        }
    }

    /**
     * Số có mã nước (dấu + hoặc 00) khác nước đang chọn. Số không có mã nước luôn là số trong nước.
     * Mã nước E.164 không mã nào là đầu của mã khác, nên so đầu chuỗi là đủ.
     */
    fun isInternational(number: String, country: Country): Boolean {
        val trimmed = number.trim()
        val digits = trimmed.filter { it.isDigit() }
        val e164 = when {
            trimmed.startsWith("+") -> digits
            digits.startsWith("00") -> digits.substring(2)
            else -> return false
        }
        return e164.isNotEmpty() && !e164.startsWith(country.dialCode)
    }

    /**
     * Lý do chặn, hoặc null nếu cho qua. `hidden`: Android báo số bị ẩn hoặc không rõ.
     * `index` là các dãy đã đổi sẵn sang dạng quốc tế có x (BlockStore tính một lần mỗi khi danh sách đổi).
     */
    fun check(
        number: String?,
        hidden: Boolean,
        data: BlockData,
        country: Country,
        index: List<Pair<String, BlockPattern>>,
        minuteOfDay: Int = 0,
        silencedRecently: (e164: String) -> Boolean = { false },
    ): BlockReason? {
        val silence = data.silenceUnknown || (data.quietHours && inQuietHours(minuteOfDay, data.quietStart, data.quietEnd))
        val fallback = if (silence) BlockReason.Unknown else null
        if (hidden || number.isNullOrBlank()) return if (data.blockHidden) BlockReason.Hidden else fallback
        val e164 = toE164(number, country)
        if (e164 != null && e164 in data.allowList) return null
        if (data.blockInternational && isInternational(number, country)) return BlockReason.International
        if (e164 == null) return fallback
        index.firstOrNull { BlockPattern.matchesE164(it.first, e164) }?.let { return BlockReason.Pattern(it.second) }
        // Số lạ vừa bị tắt chuông mà gọi lại ngay: cho đổ chuông.
        return if (fallback != null && data.repeatRings && silencedRecently(e164)) null else fallback
    }

    /** `minuteOfDay` có nằm trong khung [start, end) không; khung qua đêm khi start lớn hơn end. */
    fun inQuietHours(minuteOfDay: Int, start: Int, end: Int): Boolean = when {
        start == end -> false
        start < end -> minuteOfDay in start until end
        else -> minuteOfDay >= start || minuteOfDay < end
    }

    /** Số để hiện cho người dùng: số trong nước theo cách tách nhóm của nước đó, số nước ngoài dạng +mã nước. */
    fun display(number: String, country: Country): String {
        val e164 = toE164(number, country) ?: return number
        return if (e164.startsWith(country.dialCode)) country.format(country.typedDigits(e164)) else "+$e164"
    }
}
