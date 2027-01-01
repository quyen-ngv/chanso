package buzz.livyatan.chanso

import buzz.livyatan.chanso.data.BlockLog
import buzz.livyatan.chanso.data.BlockReason
import buzz.livyatan.chanso.data.BlockedCall
import buzz.livyatan.chanso.data.CallMatcher
import buzz.livyatan.chanso.data.CommunityUpdater
import buzz.livyatan.chanso.i18n.AppLanguage
import buzz.livyatan.chanso.i18n.applyPlurals
import java.util.Locale
import buzz.livyatan.chanso.model.BlockData
import buzz.livyatan.chanso.model.BlockPattern
import buzz.livyatan.chanso.model.Country
import buzz.livyatan.chanso.model.InstalledCommunityList
import buzz.livyatan.chanso.ui.PinLock
import buzz.livyatan.chanso.ui.Route
import buzz.livyatan.chanso.ui.Tab
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class Batch1Test {
    private val vn = Country.VIETNAM
    private val pattern = BlockPattern.create("0241234xxx", "VN")
    private val index = listOf(pattern.e164Pattern to pattern)

    private fun check(number: String?, hidden: Boolean = false, data: BlockData = BlockData()) =
        CallMatcher.check(number, hidden, data, vn, index)

    // 1.3 Chặn quốc tế và số ẩn

    @Test fun internationalOnlyWithCountryCodeOfAnotherCountry() {
        assertTrue(CallMatcher.isInternational("+14155550100", vn))
        assertTrue(CallMatcher.isInternational("0014155550100", vn))
        assertFalse(CallMatcher.isInternational("+84912345678", vn))
        assertFalse(CallMatcher.isInternational("0084912345678", vn))
        assertFalse(CallMatcher.isInternational("84912345678", vn))
        assertFalse(CallMatcher.isInternational("0912345678", vn))
        assertFalse(CallMatcher.isInternational("", vn))
    }

    @Test fun internationalBlockedOnlyWhenSwitchedOn() {
        assertNull(check("+14155550100"))
        assertEquals(BlockReason.International, check("+14155550100", data = BlockData(blockInternational = true)))
        assertNull(check("+84912345678", data = BlockData(blockInternational = true)))
    }

    @Test fun hiddenBlockedOnlyWhenSwitchedOn() {
        assertNull(check(null, hidden = true))
        assertNull(check("", hidden = false))
        assertEquals(BlockReason.Hidden, check(null, hidden = true, data = BlockData(blockHidden = true)))
        assertEquals(BlockReason.Hidden, check("", data = BlockData(blockHidden = true)))
    }

    @Test fun patternStillMatchesWithSwitchesOn() {
        val all = BlockData(blockInternational = true, blockHidden = true)
        assertEquals(BlockReason.Pattern(pattern), check("+84241234567", data = all))
        assertEquals("0241234xxx", check("0241234567")?.code)
        assertNull(check("0241235567", data = all))
    }

    @Test fun unknownCallersSilencedOnlyWhenSwitchedOn() {
        val on = BlockData(silenceUnknown = true)
        assertNull(check("0912345678"))
        assertEquals(BlockReason.Unknown, check("0912345678", data = on))
        assertEquals(BlockReason.Unknown, check(null, hidden = true, data = on))
        // Số trong danh sách chặn vẫn bị từ chối hẳn chứ không chỉ tắt chuông.
        assertEquals(BlockReason.Pattern(pattern), check("0241234567", data = on))
        assertEquals(BlockReason.Hidden, check(null, hidden = true, data = on.copy(blockHidden = true)))
    }

    @Test fun allowedNumberPassesEveryRule() {
        val data = BlockData(silenceUnknown = true, blockInternational = true, allowList = listOf("84241234567", "14155550100"))
        // Nằm trong dãy bị chặn, là số nước ngoài, là số lạ: vẫn được gọi.
        assertNull(check("0241234567", data = data))
        assertNull(check("+14155550100", data = data))
        assertEquals(BlockReason.Pattern(pattern), check("0241234568", data = data))
    }

    @Test fun quietHoursSilenceUnknownOnlyInsideTheWindow() {
        val data = BlockData(quietHours = true, quietStart = 21 * 60, quietEnd = 7 * 60)
        fun at(hour: Int) = CallMatcher.check("0912345678", false, data, vn, index, minuteOfDay = hour * 60)
        assertEquals(BlockReason.Unknown, at(22))
        assertEquals(BlockReason.Unknown, at(3))
        assertNull(at(7))
        assertNull(at(12))
        // Khung trong ngày, và khung rỗng.
        assertEquals(true, CallMatcher.inQuietHours(13 * 60, 12 * 60, 14 * 60))
        assertEquals(false, CallMatcher.inQuietHours(15 * 60, 12 * 60, 14 * 60))
        assertEquals(false, CallMatcher.inQuietHours(600, 600, 600))
    }

    @Test fun repeatCallerRingsOnSecondCallUnlessSwitchedOff() {
        val on = BlockData(silenceUnknown = true)
        fun again(data: BlockData, number: String = "0912345678") =
            CallMatcher.check(number, false, data, vn, index, silencedRecently = { it == "84912345678" })
        assertNull(again(on))
        assertEquals(BlockReason.Unknown, again(on.copy(repeatRings = false)))
        assertEquals(BlockReason.Unknown, again(on, number = "0987654321"))
        // Số trong danh sách chặn gọi lại bao nhiêu lần vẫn bị chặn.
        assertEquals(BlockReason.Pattern(pattern), CallMatcher.check("0241234567", false, on, vn, index, silencedRecently = { true }))
    }

    @Test fun alertsOnceWhenBlockingRoleIsLost() {
        val shouldAlert = buzz.livyatan.chanso.reminders.ProtectionCheck::shouldAlert
        assertEquals(true, shouldAlert(false, true, false))
        // Chưa từng bật, đang bật, hoặc đã báo rồi thì không báo.
        assertEquals(false, shouldAlert(false, false, false))
        assertEquals(false, shouldAlert(true, true, false))
        assertEquals(false, shouldAlert(false, true, true))
    }

    @Test fun displaysDomesticGroupedAndForeignWithPlus() {
        assertEquals("0241 234 567", CallMatcher.display("+84241234567", vn))
        assertEquals("+14155550100", CallMatcher.display("+14155550100", vn))
    }

    // 1.1 Nhật ký đã chặn

    @Test fun logKeepsNewestFirstAndCaps() {
        var list = emptyList<BlockedCall>()
        repeat(5) { list = BlockLog.append(list, BlockedCall("0241234$it", "0241234xxx", "VN", it.toLong()), max = 3) }
        assertEquals(listOf(4L, 3L, 2L), list.map { it.at })
        assertEquals(2, BlockLog.countSince(list, 3L))
    }

    // 1.2 Tự cập nhật

    @Test fun updateDueEvery24HoursWithAccessAndLists() {
        val day = CommunityUpdater.INTERVAL
        assertTrue(CommunityUpdater.isDue(0, day, accessActive = true, hasLists = true))
        assertFalse(CommunityUpdater.isDue(1, day, accessActive = true, hasLists = true))
        assertFalse(CommunityUpdater.isDue(0, day, accessActive = false, hasLists = true))
        assertFalse(CommunityUpdater.isDue(0, day, accessActive = true, hasLists = false))
    }

    @Test fun onlyNewerAutoUpdatingListsAreOutdated() {
        fun list(id: String, version: Int, auto: Boolean = true) =
            InstalledCommunityList(id, "L$id", "VN", version, listOf("0241234xxx"), 0, auto)
        val installed = listOf(list("1", 2), list("2", 5), list("3", 1, auto = false), list("4", 1))
        val remote = mapOf("1" to 3, "2" to 5, "3" to 9)
        assertEquals(listOf("1"), CommunityUpdater.outdated(installed, remote).map { it.id })
    }

    // 1.4 Số nhiều tiếng Anh

    @Test fun pluralsPickByArgument() {
        val t = "Blocking %1\$d {1:pattern|patterns} and %2\$d {2:number|numbers}"
        assertEquals("Blocking %1\$d pattern and %2\$d numbers", applyPlurals(t, arrayOf(1, 0)))
        assertEquals("Blocking %1\$d patterns and %2\$d number", applyPlurals(t, arrayOf(3, 1)))
        // Thiếu tham số thì lấy dạng số nhiều; chuỗi không có cú pháp thì giữ nguyên.
        assertEquals("y none", applyPlurals("{1:x|y} none", emptyArray<Any?>()))
        assertEquals("%d số", applyPlurals("%d số", arrayOf(1)))
        // Tham số đã định dạng thành chữ.
        assertEquals("%s call", applyPlurals("%s {1:call|calls}", arrayOf("1")))
        assertEquals("%s calls", applyPlurals("%s {1:call|calls}", arrayOf("1.000")))
    }

    @Test fun pluralsThreeFormsForRussianAndPolish() {
        val t = "{1:номер|номера|номеров}"
        fun ru(n: Int) = applyPlurals(t, arrayOf(n), "ru")
        assertEquals(listOf("номер", "номера", "номеров", "номеров", "номер", "номера", "номеров"),
            listOf(1, 3, 5, 11, 21, 22, 112).map(::ru))
        // Tiếng Ba Lan: chỉ đúng số 1 mới là dạng "một"; 21 là dạng "nhiều".
        val p = "{1:numer|numery|numerów}"
        assertEquals(listOf("numer", "numery", "numerów", "numerów", "numery"),
            listOf(1, 4, 12, 21, 23).map { applyPlurals(p, arrayOf(it), "pl") })
        // Dãy hai dạng trong tiếng Nga vẫn chọn theo "đúng 1 hay không".
        assertEquals("b", applyPlurals("{1:a|b}", arrayOf(21), "ru"))
    }

    @Test fun languageFollowsDevice() {
        fun pick(tag: String) = AppLanguage.systemDefault(Locale.forLanguageTag(tag))
        assertEquals(AppLanguage.VIETNAMESE, pick("vi-VN"))
        assertEquals(AppLanguage.SPANISH, pick("es-MX"))
        assertEquals(AppLanguage.CHINESE_TRADITIONAL, pick("zh-TW"))
        assertEquals(AppLanguage.CHINESE_TRADITIONAL, pick("zh-Hant-HK"))
        assertEquals(AppLanguage.CHINESE_SIMPLIFIED, pick("zh-CN"))
        assertEquals(AppLanguage.INDONESIAN, pick("id-ID"))
        // Ngôn ngữ app chưa có: tiếng Anh.
        assertEquals(AppLanguage.ENGLISH, pick("sv-SE"))
    }

    @Test
    fun pinProtectsScreensThatCanWeakenBlocking() {
        assertFalse(PinLock.isProtected(Tab.HOME, null))
        assertFalse(PinLock.isProtected(Tab.HOME, Route.BlockedCalls))
        assertFalse(PinLock.isProtected(Tab.HOME, Route.AddBlock))
        assertTrue(PinLock.isProtected(Tab.HOME, Route.Community))
        assertTrue(PinLock.isProtected(Tab.HOME, Route.AddAllowed))
        assertTrue(PinLock.isProtected(Tab.LIST, null))
        assertTrue(PinLock.isProtected(Tab.SETTINGS, null))
        assertTrue(PinLock.isProtected(Tab.SETTINGS, Route.SetPin))
    }

    @Test
    fun pinHashDependsOnSaltAndPin() {
        assertEquals(PinLock.hash("ab", "1234"), PinLock.hash("ab", "1234"))
        assertFalse(PinLock.hash("ab", "1234") == PinLock.hash("ab", "1235"))
        assertFalse(PinLock.hash("ab", "1234") == PinLock.hash("cd", "1234"))
    }
}
