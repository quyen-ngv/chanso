package buzz.livyatan.chanso.ui

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshots.SnapshotStateList
import buzz.livyatan.chanso.data.CommunityListSummary
import buzz.livyatan.chanso.data.OcrNumber

enum class Tab { HOME, LIST, SETTINGS }

/** Màn "Đã chặn xong". `isRemoval`: bỏ chặn hoặc gỡ danh sách thì màn xong đổi lời. */
data class DoneJob(val summary: String, val isRemoval: Boolean = false)

sealed interface Route {
    data object AddBlock : Route
    /** Thêm số vào danh sách luôn cho gọi. */
    data object AddAllowed : Route
    data object ScanGuide : Route
    data class Suggestions(val numbers: List<OcrNumber>) : Route
    data class Done(val job: DoneJob) : Route
    data object Community : Route
    data class CommunityDetail(val summary: CommunityListSummary) : Route
    data object Share : Route
    data object CountryPicker : Route
    data object LanguagePicker : Route
    data object BlockedCalls : Route
    data object SetPin : Route
}

/** Điều hướng: 3 tab, mỗi tab một chồng màn riêng như NavigationStack của bản iOS. */
object Router {
    var tab by mutableStateOf(Tab.HOME)
        private set
    private val stacks: Map<Tab, SnapshotStateList<Route>> = Tab.entries.associateWith { mutableStateListOf() }
    var showPaywall by mutableStateOf(false)

    fun stack(tab: Tab = this.tab): List<Route> = stacks.getValue(tab)

    fun push(route: Route) {
        stacks.getValue(tab).add(route)
    }

    fun pop() {
        val s = stacks.getValue(tab)
        if (s.isNotEmpty()) s.removeAt(s.lastIndex)
    }

    fun popToRoot() {
        stacks.values.forEach { it.clear() }
    }

    fun go(to: Tab) {
        popToRoot()
        tab = to
    }

    /** Nút quay lại của hệ thống. Trả về false khi đã ở gốc Trang chủ (để thoát app). */
    fun back(): Boolean {
        val s = stacks.getValue(tab)
        return when {
            s.isNotEmpty() && s.last() is Route.Done -> { go(tab); true }
            s.isNotEmpty() -> { pop(); true }
            tab != Tab.HOME -> { go(Tab.HOME); true }
            else -> false
        }
    }
}
