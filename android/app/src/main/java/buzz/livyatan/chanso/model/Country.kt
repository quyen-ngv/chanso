package buzz.livyatan.chanso.model

import buzz.livyatan.chanso.i18n.Lang
import java.text.Collator
import java.util.Locale

/**
 * Cấu hình số điện thoại theo quốc gia.
 * `trunkPrefix` là số đầu bị bỏ khi đổi sang dạng quốc tế (Việt Nam: 0).
 * `typedLengths` là độ dài hợp lệ của số như người dùng gõ (kể cả số đầu 0).
 */
data class Country(
    val code: String,
    val dialCode: String,
    val trunkPrefix: String?,
    val typedLengths: IntRange,
    val grouping: List<Int>,
) {
    @Suppress("DEPRECATION")
    val localizedName: String
        get() = Locale("", code).getDisplayCountry(Lang.locale).ifBlank { code }

    /** Đổi số người dùng gõ sang chuỗi chữ số quốc tế không dấu +, ví dụ "0938123456" -> "84938123456". */
    fun e164Digits(typed: String): String {
        var national = typed
        val trunk = trunkPrefix
        if (trunk != null && national.startsWith(trunk) && national.length > trunk.length) {
            national = national.substring(trunk.length)
        }
        return dialCode + national
    }

    /** Ngược lại: từ chuỗi quốc tế về dạng người dùng quen nhìn. */
    fun typedDigits(fromE164: String): String {
        if (!fromE164.startsWith(dialCode)) return fromE164
        val national = fromE164.substring(dialCode.length)
        return (trunkPrefix ?: "") + national
    }

    /** Tách nhóm để hiển thị, ví dụ "0241234xxx" -> "0241 234 xxx". */
    fun format(typed: String): String {
        var groups = grouping
        if (groups.isEmpty() || typed.length != groups.sum()) {
            // Số không đúng độ dài chuẩn: nhóm 4 đầu rồi 3-3-... từ trái sang.
            val g = mutableListOf<Int>()
            var remaining = typed.length
            if (remaining > 7) { g += 4; remaining -= 4 }
            while (remaining > 0) {
                val n = minOf(if (remaining == 4) 4 else 3, remaining)
                g += n
                remaining -= n
            }
            groups = g
        }
        val out = mutableListOf<String>()
        var index = 0
        for (g in groups) {
            if (index >= typed.length) break
            val end = minOf(index + g, typed.length)
            out += typed.substring(index, end)
            index = end
        }
        return out.joinToString(" ")
    }

    companion object {
        val VIETNAM = Country("VN", "84", "0", 8..11, listOf(4, 3, 3))

        val detailed: List<Country> = listOf(
            VIETNAM,
            Country("US", "1", null, 10..10, listOf(3, 3, 4)),
            Country("CA", "1", null, 10..10, listOf(3, 3, 4)),
            Country("GB", "44", "0", 10..11, listOf(5, 3, 3)),
            Country("AU", "61", "0", 10..10, listOf(4, 3, 3)),
            Country("DE", "49", "0", 10..12, listOf(4, 3, 4)),
            Country("FR", "33", "0", 10..10, listOf(2, 2, 2, 2, 2)),
            Country("JP", "81", "0", 10..11, listOf(3, 4, 4)),
            Country("KR", "82", "0", 10..11, listOf(3, 4, 4)),
            Country("TH", "66", "0", 9..10, listOf(3, 3, 4)),
            Country("ID", "62", "0", 10..13, listOf(4, 4, 4)),
            Country("PH", "63", "0", 10..11, listOf(4, 3, 4)),
            Country("MY", "60", "0", 9..11, listOf(3, 4, 4)),
            Country("SG", "65", null, 8..8, listOf(4, 4)),
            Country("IN", "91", "0", 10..11, listOf(5, 5)),
            Country("TW", "886", "0", 9..10, listOf(4, 3, 3)),
            Country("CN", "86", "0", 11..12, listOf(3, 4, 4)),
        )

        /** Mọi quốc gia có mã điện thoại: các nước có cấu hình riêng trước, còn lại dùng cấu hình chung. */
        val all: List<Country> by lazy {
            val known = detailed.map { it.code }.toSet()
            detailed + DialCodes.table.filterKeys { it !in known }.map { (code, dial) ->
                Country(code, dial, DialCodes.trunkPrefix(code), 6..15, emptyList())
            }
        }

        private val byCodeMap by lazy { all.associateBy { it.code } }

        fun byCode(code: String?): Country? = code?.let { byCodeMap[it.uppercase()] }

        /** Quốc gia theo vùng của máy (SIM hoặc cài đặt vùng), mặc định Việt Nam. */
        fun forRegion(region: String?): Country = byCode(region) ?: VIETNAM

        private var sortedCache: Pair<String, List<Country>>? = null

        /** Nước đang chọn đứng đầu, còn lại theo tên trong ngôn ngữ đang dùng. */
        fun sorted(first: String): List<Country> {
            val lang = Lang.current.code
            val byName = sortedCache?.takeIf { it.first == lang }?.second ?: run {
                val collator = Collator.getInstance(Lang.locale)
                all.map { it to it.localizedName }.sortedWith { a, b -> collator.compare(a.second, b.second) }
                    .map { it.first }.also { sortedCache = lang to it }
            }
            return listOfNotNull(byCode(first)) + byName.filter { it.code != first }
        }
    }
}
