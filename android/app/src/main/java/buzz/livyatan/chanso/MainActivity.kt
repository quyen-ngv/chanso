package buzz.livyatan.chanso

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Density
import androidx.lifecycle.lifecycleScope
import buzz.livyatan.chanso.data.Billing
import buzz.livyatan.chanso.data.BlockStore
import buzz.livyatan.chanso.data.CommunityUpdater
import buzz.livyatan.chanso.reminders.Reminders
import buzz.livyatan.chanso.screening.CallBlocking
import buzz.livyatan.chanso.ui.AppState
import buzz.livyatan.chanso.ui.ChansoRoot
import buzz.livyatan.chanso.ui.PinLock
import buzz.livyatan.chanso.ui.Router
import buzz.livyatan.chanso.ui.theme.CSColor
import androidx.compose.ui.graphics.toArgb
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.light(android.graphics.Color.TRANSPARENT, android.graphics.Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.light(CSColor.Card.toArgb(), CSColor.Card.toArgb()),
        )
        handleIntent(intent)
        setContent {
            // Chữ phóng theo cỡ chữ của máy nhưng chặn ở 1,3 lần để nút và ô nhập không vỡ (như AX2 bên iOS).
            val density = LocalDensity.current
            CompositionLocalProvider(
                LocalDensity provides Density(density.density, density.fontScale.coerceAtMost(1.3f))
            ) {
                ChansoRoot()
            }
        }
        lifecycleScope.launch {
            Billing.isPurchased.drop(1).collect { Reminders.schedule(this@MainActivity) }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handleIntent(intent)
    }

    override fun onResume() {
        super.onResume()
        CallBlocking.refresh(this)
        Billing.countryCode = BlockStore.country.code
        AppState.tick++
        lifecycleScope.launch {
            Billing.load()
            Reminders.schedule(this@MainActivity)
            // Sau Billing.load(): cần biết đã mua chưa để quyết định có nhận cập nhật cộng đồng không.
            CommunityUpdater.refreshIfDue(this@MainActivity)
        }
    }

    /** Rời app thì khoá lại: lần sau vào Danh sách hay Cài đặt phải nhập mã. */
    override fun onStop() {
        super.onStop()
        PinLock.lock()
    }

    /** Bấm vào lời nhắc hết dùng thử: mở màn mua. */
    private fun handleIntent(intent: Intent?) {
        if (intent?.getStringExtra(Reminders.EXTRA_ROUTE) == "paywall" && !Billing.isPurchased.value) {
            Router.showPaywall = true
        }
    }
}
