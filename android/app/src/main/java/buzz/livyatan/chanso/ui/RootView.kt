package buzz.livyatan.chanso.ui

import android.app.Activity
import android.content.Context
import android.os.SystemClock
import androidx.activity.compose.BackHandler
import androidx.activity.compose.LocalActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.selection.selectable
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.FormatListBulleted
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.collectAsState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import buzz.livyatan.chanso.data.Billing
import buzz.livyatan.chanso.data.TrialManager
import buzz.livyatan.chanso.i18n.L
import buzz.livyatan.chanso.i18n.Lang
import buzz.livyatan.chanso.screening.CallBlocking
import buzz.livyatan.chanso.ui.components.LineDivider
import buzz.livyatan.chanso.ui.screens.AddBlockScreen
import buzz.livyatan.chanso.ui.screens.BlockListScreen
import buzz.livyatan.chanso.ui.screens.BlockedCallsScreen
import buzz.livyatan.chanso.ui.screens.CommunityDetailScreen
import buzz.livyatan.chanso.ui.screens.CommunityScreen
import buzz.livyatan.chanso.ui.screens.CountryPickerScreen
import buzz.livyatan.chanso.ui.screens.DoneScreen
import buzz.livyatan.chanso.ui.screens.HomeScreen
import buzz.livyatan.chanso.ui.screens.LanguagePickerScreen
import buzz.livyatan.chanso.ui.screens.PaywallScreen
import buzz.livyatan.chanso.ui.screens.ScanGuideScreen
import buzz.livyatan.chanso.ui.screens.SettingsScreen
import buzz.livyatan.chanso.ui.screens.ShareScreen
import buzz.livyatan.chanso.ui.screens.SuggestionsScreen
import buzz.livyatan.chanso.ui.screens.WelcomeScreen
import buzz.livyatan.chanso.ui.theme.CSColor
import buzz.livyatan.chanso.ui.theme.CSFont
import buzz.livyatan.chanso.ui.theme.CSSpacing

/** Trạng thái nhỏ của app. `tick` tăng mỗi lần quay lại app để tính lại những gì theo giờ (hạn dùng thử). */
object AppState {
    var tick by mutableIntStateOf(0)
    var hasOnboarded by mutableStateOf(false)
        private set
    private lateinit var appContext: Context

    fun init(context: Context) {
        appContext = context.applicationContext
        hasOnboarded = prefs().getBoolean("hasOnboarded", false)
    }

    fun finishOnboarding() {
        hasOnboarded = true
        prefs().edit().putBoolean("hasOnboarded", true).apply()
    }

    private fun prefs() = appContext.getSharedPreferences("settings", Context.MODE_PRIVATE)
}

@Composable
fun ChansoRoot() {
    val language = Lang.current
    key(language) {
        val activity = LocalActivity.current
        val purchased by Billing.isPurchased.collectAsState()
        val justPurchased by Billing.justPurchased.collectAsState()
        @Suppress("UNUSED_VARIABLE") val tick = AppState.tick
        val locked = !purchased && !TrialManager.isActive
        val onboarded = AppState.hasOnboarded
        val showPaywall = onboarded && (locked || Router.showPaywall || justPurchased)

        Box(Modifier.fillMaxSize().background(CSColor.Background)) {
            // Màn mua phủ lên trên: giấu màn bên dưới khỏi trình đọc màn hình để không đọc nhầm nút bị che.
            Box(if (showPaywall) Modifier.clearAndSetSemantics {} else Modifier) {
                if (onboarded) MainTabs() else WelcomeScreen()
            }
            if (showPaywall) PaywallScreen(canClose = !locked)
        }

        BackHandler {
            when {
                showPaywall && !locked && !justPurchased -> Router.showPaywall = false
                showPaywall -> activity?.moveTaskToBack(true)
                !onboarded || !Router.back() -> activity?.finish()
            }
        }
    }
}

@Composable
private fun MainTabs() {
    val tab = Router.tab
    val top = Router.stack(tab).lastOrNull()
    key(tab, Router.stack(tab).size) {
        if (PinLock.locked && PinLock.isProtected(tab, top)) PinUnlockScreen(onBack = { Router.go(Tab.HOME) })
        else when (top) {
            null -> when (tab) {
                Tab.HOME -> HomeScreen()
                Tab.LIST -> BlockListScreen()
                Tab.SETTINGS -> SettingsScreen()
            }
            Route.AddBlock -> AddBlockScreen()
            Route.AddAllowed -> AddBlockScreen(allow = true)
            Route.ScanGuide -> ScanGuideScreen()
            is Route.Suggestions -> SuggestionsScreen(top.numbers)
            is Route.Done -> DoneScreen(top.job)
            Route.Community -> CommunityScreen()
            is Route.CommunityDetail -> CommunityDetailScreen(top.summary)
            Route.Share -> ShareScreen()
            Route.CountryPicker -> CountryPickerScreen()
            Route.LanguagePicker -> LanguagePickerScreen()
            Route.BlockedCalls -> BlockedCallsScreen()
            Route.SetPin -> SetPinScreen()
        }
    }
}

/** Khung cho 3 màn gốc có thanh tab. */
@Composable
fun TabScreen(content: @Composable ColumnScope.() -> Unit) {
    // Chừa thanh trạng thái ở khung ngoài, không phải trong phần cuộn: nội dung cuộn không chạy lên dưới giờ, pin.
    Column(Modifier.fillMaxSize().background(CSColor.Background).statusBarsPadding()) {
        Column(
            Modifier.weight(1f).fillMaxWidth().verticalScroll(rememberScrollState())
                .padding(horizontal = CSSpacing.Screen).padding(top = 8.dp, bottom = 16.dp),
            verticalArrangement = Arrangement.spacedBy(CSSpacing.CardGap),
            content = content,
        )
        TabBar()
    }
}

/** Thanh tab: đúng 3 tab, biểu tượng 30, chữ 15/600. */
@Composable
private fun TabBar() {
    Column(Modifier.fillMaxWidth().background(CSColor.Card).navigationBarsPadding()) {
        LineDivider()
        Row(Modifier.fillMaxWidth().padding(top = 8.dp, bottom = 6.dp)) {
            TabItem(Tab.HOME, Icons.Filled.Home, L("Trang chủ"))
            TabItem(Tab.LIST, Icons.AutoMirrored.Filled.FormatListBulleted, L("Danh sách"))
            TabItem(Tab.SETTINGS, Icons.Filled.Settings, L("Cài đặt"))
        }
    }
}

@Composable
private fun androidx.compose.foundation.layout.RowScope.TabItem(tab: Tab, icon: ImageVector, title: String) {
    val selected = Router.tab == tab
    val color = if (selected) CSColor.Blue else CSColor.TextSecondary
    Column(
        Modifier.weight(1f).heightIn(min = 56.dp)
            .selectable(selected = selected, role = Role.Tab) { if (selected) Router.popToRoot() else Router.go(tab) },
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(2.dp),
    ) {
        Icon(icon, contentDescription = null, tint = color, modifier = Modifier.size(30.dp))
        Text(title, style = CSFont.Small, color = color, maxLines = 1)
    }
}

/**
 * Hỏi Android cho Chanso làm "ứng dụng chặn cuộc gọi". Hộp thoại hệ thống tự đóng ngay nếu người dùng
 * đã từ chối 2 lần; khi đó mở Cài đặt → Ứng dụng mặc định để người dùng tự chọn.
 */
@Composable
fun rememberEnableCallBlocking(onResult: (Boolean) -> Unit = {}): () -> Unit {
    val context = LocalContext.current
    var launchedAt by remember { mutableLongStateOf(0L) }
    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        CallBlocking.refresh(context)
        val enabled = CallBlocking.enabled.value
        val instant = SystemClock.elapsedRealtime() - launchedAt < 600
        if (!enabled && result.resultCode != Activity.RESULT_OK && instant) {
            runCatching { context.startActivity(CallBlocking.settingsIntent()) }
        }
        onResult(enabled)
    }
    return {
        val intent = CallBlocking.requestIntent(context)
        if (intent != null) {
            launchedAt = SystemClock.elapsedRealtime()
            launcher.launch(intent)
        } else {
            runCatching { context.startActivity(CallBlocking.settingsIntent()) }
        }
    }
}
