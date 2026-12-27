package buzz.livyatan.chanso.data

import buzz.livyatan.chanso.model.BlockPattern
import buzz.livyatan.chanso.model.Country

/** Một số đọc được từ ảnh, kèm số lần gọi nếu nhật ký cuộc gọi ghi "(3)" bên cạnh. */
data class OcrNumber(val typed: String, val count: Int)

/** Một gợi ý chặn để người dùng duyệt. */
data class Suggestion(
    val raw: String,
    val kind: Kind,
    val totalCalls: Int,
    val members: List<String>,
) {
    enum class Kind { EXACT, PREFIX, SHAPE }
    val id: String get() = raw
}

/**
 * Tìm dãy số chung cho các số làm phiền đọc từ ảnh.
 *
 * Hai dạng dãy số được xét:
 * - Cùng đầu, khác đuôi: `0241234xxx`.
 * - Cùng đầu ngắn và cùng một khúc giữa, khác phần còn lại: `02xx889xxxx`
 *   (các tổng đài đổi đầu vùng nhưng giữ khúc giữa, ví dụ 0273 889…, 0262 889…).
 * Khúc giữa phải dài từ 3 chữ số để không gom nhầm số người quen.
 */
object SuggestionEngine {
    private const val THRESHOLD = 2
    private const val MAX_TAIL_ONLY = 4
    private const val MIN_PREFIX = 2
    private const val MIN_MIDDLE = 3
    /** Gợi ý giữ tối đa 6 chữ x: dãy 10 triệu số từ vài số trong ảnh là quá rộng. */
    private const val MAX_SUGGESTED_WILDCARDS = 6

    private class Shape(val fixed: BooleanArray, val wildcards: Int, val hasGap: Boolean) {
        fun key(s: String): String = buildString(s.length) {
            for (i in s.indices) append(if (fixed[i]) s[i] else 'x')
        }
    }

    /** Dãy càng rộng càng cần nhiều số làm bằng chứng; dạng có khúc giữa luôn cần 3 số. */
    private fun minMembers(shape: Shape) = if (shape.hasGap || shape.wildcards > 3) 3 else 2

    private fun shapes(length: Int): List<Shape> {
        val out = mutableListOf<Shape>()
        for (t in 1..MAX_TAIL_ONLY) {
            if (length - t >= MIN_PREFIX) {
                out += Shape(BooleanArray(length) { it < length - t }, t, false)
            }
        }
        for (p in MIN_PREFIX until length) for (g in 1 until length) for (m in MIN_MIDDLE until length) {
            val t = length - p - g - m
            if (t < 0 || g + t > MAX_SUGGESTED_WILDCARDS) continue
            out += Shape(BooleanArray(length) { i -> i < p || (i >= p + g && i < p + g + m) }, g + t, true)
        }
        return out
    }

    private class Candidate(val raw: String, val shape: Shape, val members: List<OcrNumber>)

    fun suggest(numbers: List<OcrNumber>, country: Country, isBlocked: (String) -> Boolean): List<Suggestion> {
        val fresh = numbers.filter { !isBlocked(it.typed) }
        val result = mutableListOf<Suggestion>()
        val covered = mutableSetOf<String>()

        // Tham lam: mỗi vòng chọn dãy gom được nhiều số nhất, hoà thì chọn dãy hẹp hơn.
        for ((length, group) in fresh.groupBy { it.typed.length }) {
            if (BlockPattern.validate("0".repeat(length), country) != null) continue
            val shapes = shapes(length)
            while (true) {
                val remaining = group.filter { it.typed !in covered }
                if (remaining.size < 2) break
                var best: Candidate? = null
                for (shape in shapes) {
                    val buckets = remaining.groupBy { shape.key(it.typed) }
                    for ((raw, members) in buckets) {
                        if (members.size < minMembers(shape)) continue
                        val c = Candidate(raw, shape, members)
                        if (best == null || better(c, best)) best = c
                    }
                }
                val pick = best ?: break
                result += Suggestion(
                    raw = pick.raw,
                    kind = if (pick.shape.hasGap) Suggestion.Kind.SHAPE else Suggestion.Kind.PREFIX,
                    totalCalls = pick.members.sumOf { it.count },
                    members = pick.members.map { it.typed }.sorted(),
                )
                pick.members.forEach { covered += it.typed }
            }
        }

        // Cùng một số gọi từ 2 lần.
        for (n in fresh) {
            if (n.count >= THRESHOLD && n.typed !in covered) {
                result += Suggestion(n.typed, Suggestion.Kind.EXACT, n.count, listOf(n.typed))
            }
        }
        return result.sortedWith(compareByDescending<Suggestion> { it.totalCalls }.thenBy { it.raw })
    }

    private fun better(a: Candidate, b: Candidate): Boolean {
        if (a.members.size != b.members.size) return a.members.size > b.members.size
        if (a.shape.wildcards != b.shape.wildcards) return a.shape.wildcards < b.shape.wildcards
        if (a.shape.hasGap != b.shape.hasGap) return !a.shape.hasGap
        return a.raw < b.raw
    }
}
