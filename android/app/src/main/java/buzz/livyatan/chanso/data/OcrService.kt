package buzz.livyatan.chanso.data

import android.content.Context
import android.net.Uri
import buzz.livyatan.chanso.i18n.L
import buzz.livyatan.chanso.model.Country
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import kotlinx.coroutines.tasks.await
import kotlin.math.abs
import kotlin.math.max

/** Đọc số điện thoại từ ảnh chụp màn hình nhật ký cuộc gọi, bằng ML Kit chạy trên máy. */
object OcrService {
    class OcrException(message: String) : Exception(message)

    private val regex = Regex("""(\+?\d[\d\s.\-]{6,18}\d)(?:\s*\((\d{1,3})\))?""")

    private data class Hit(val typed: String, var count: Int, val midY: Float, val height: Float)

    /** Đọc mọi số điện thoại trong các ảnh, gộp số trùng và cộng số lần gọi. */
    suspend fun recognize(context: Context, images: List<Uri>, country: Country): List<OcrNumber> {
        val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
        val merged = linkedMapOf<String, Int>()
        var opened = 0
        try {
            for (uri in images) {
                val image = runCatching { InputImage.fromFilePath(context, uri) }.getOrNull() ?: continue
                opened++
                val text = recognizer.process(image).await()
                // Một dòng cuộc gọi có thể hiện số hai lần (dòng chính và dòng xám bên dưới).
                // Số trùng nằm cách nhau chưa tới hai lần chiều cao chữ là cùng một cuộc gọi, chỉ tính một lần.
                val hits = mutableListOf<Hit>()
                for (block in text.textBlocks) for (line in block.lines) {
                    val box = line.boundingBox
                    val midY = box?.exactCenterY() ?: 0f
                    val h = box?.height()?.toFloat() ?: 0f
                    for ((typed, count) in extractNumbers(line.text, country)) {
                        val same = hits.firstOrNull { it.typed == typed && abs(it.midY - midY) < 2 * max(it.height, h) }
                        if (same != null) same.count = max(same.count, count) else hits += Hit(typed, count, midY, h)
                    }
                }
                for (hit in hits) merged[hit.typed] = (merged[hit.typed] ?: 0) + hit.count
            }
        } finally {
            recognizer.close()
        }
        if (opened == 0) throw OcrException(L("Không mở được ảnh."))
        if (merged.isEmpty()) throw OcrException(L("Không thấy số điện thoại nào trong ảnh. Hãy chụp lại rõ hơn."))
        return merged.map { OcrNumber(it.key, it.value) }
            .sortedWith(compareByDescending<OcrNumber> { it.count }.thenBy { it.typed })
    }

    /** Tìm số trong một dòng chữ. Chấp nhận "+84 938 123 456", "0938.123.456", "0241 234 5678 (3)". */
    fun extractNumbers(line: String, country: Country): List<Pair<String, Int>> {
        val out = mutableListOf<Pair<String, Int>>()
        for (m in regex.findAll(line)) {
            var digits = m.groupValues[1].filter { it.isDigit() || it == '+' }
            val count = m.groupValues[2].toIntOrNull()?.coerceAtLeast(1) ?: 1
            if (digits.startsWith("+")) {
                digits = country.typedDigits(digits.substring(1).filter { it.isDigit() })
            } else if (digits.startsWith(country.dialCode) && digits.length !in country.typedLengths) {
                digits = country.typedDigits(digits)
            }
            digits = digits.filter { it.isDigit() }
            if (digits.length !in country.typedLengths) continue
            out += digits to count
        }
        return out
    }
}
