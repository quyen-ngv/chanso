package buzz.livyatan.chanso

import buzz.livyatan.chanso.data.CallMatcher
import buzz.livyatan.chanso.data.OcrNumber
import buzz.livyatan.chanso.data.OcrService
import buzz.livyatan.chanso.data.Suggestion
import buzz.livyatan.chanso.data.SuggestionEngine
import buzz.livyatan.chanso.model.BlockPattern
import buzz.livyatan.chanso.model.Country
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class MatchingTest {
    private val vn = Country.VIETNAM

    private fun hits(pattern: String, incoming: String): Boolean {
        val p = BlockPattern.create(pattern, "VN")
        val e164 = CallMatcher.toE164(incoming, vn) ?: return false
        return BlockPattern.matchesE164(p.e164Pattern, e164)
    }

    @Test fun matchesIncomingInEveryForm() {
        assertTrue(hits("0241234xxx", "+84241234567"))
        assertTrue(hits("0241234xxx", "0241234567"))
        assertTrue(hits("0241234xxx", "84241234567"))
        assertTrue(hits("0241234xxx", "0084241234567"))
        assertTrue(hits("0241234xxx", "+84 24 1234 567"))
        assertFalse(hits("0241234xxx", "+84241235567"))
        assertFalse(hits("0241234xxx", "+8424123456"))
        assertTrue(hits("0912345678", "+84912345678"))
        assertFalse(hits("0912345678", "+14155550100"))
    }

    @Test fun formatsAndValidates() {
        assertEquals("0241 234 xxx", vn.format("0241234xxx"))
        assertEquals("0241234xxx", BlockPattern.normalize("0241.234-X*?"))
        assertTrue(BlockPattern.validate("02xxxxxxxx", vn) is BlockPattern.ValidationError.TooManyWildcards)
        assertEquals(1000L, BlockPattern.create("0241234xxx", "VN").expandedCount)
    }

    @Test fun readsNumbersFromCallLogLines() {
        val found = OcrService.extractNumbers("0241 234 5678 (3)  +84 938 123 456", vn)
        assertEquals(listOf("02412345678" to 3, "0938123456" to 1), found)
    }

    @Test fun suggestsSharedPrefix() {
        val numbers = listOf("0111899123", "0111899456", "0111899789").map { OcrNumber(it, 1) }
        val s = SuggestionEngine.suggest(numbers, vn) { false }
        assertEquals(1, s.size)
        assertEquals("0111899xxx", s[0].raw)
        assertEquals(Suggestion.Kind.PREFIX, s[0].kind)
    }
}
