package buzz.livyatan.chanso.ui

import android.content.Context
import android.content.SharedPreferences
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import buzz.livyatan.chanso.i18n.L
import buzz.livyatan.chanso.ui.components.BackLink
import buzz.livyatan.chanso.ui.components.ErrorBox
import buzz.livyatan.chanso.ui.components.ScreenScaffold
import buzz.livyatan.chanso.ui.components.ScreenTitle
import buzz.livyatan.chanso.ui.screens.Keypad
import buzz.livyatan.chanso.ui.theme.CSColor
import buzz.livyatan.chanso.ui.theme.CSFont
import java.security.MessageDigest
import java.security.SecureRandom

/**
 * Khoá bằng mã PIN: con đặt mã một lần, bố mẹ (hay kẻ lừa đảo đang hướng dẫn qua điện thoại) không
 * tắt được chặn. Mở khoá giữ đến khi rời app. Trang chủ, nhật ký và việc chặn thêm số thì không khoá.
 */
object PinLock {
    const val LENGTH = 4
    var isSet by mutableStateOf(false)
        private set
    var unlocked by mutableStateOf(false)
        private set
    private lateinit var prefs: SharedPreferences

    fun init(context: Context) {
        prefs = context.applicationContext.getSharedPreferences("settings", Context.MODE_PRIVATE)
        isSet = prefs.contains(KEY_HASH)
    }

    val locked: Boolean get() = isSet && !unlocked

    fun set(pin: String) {
        val salt = ByteArray(16).also { SecureRandom().nextBytes(it) }.joinToString("") { "%02x".format(it) }
        prefs.edit().putString(KEY_SALT, salt).putString(KEY_HASH, hash(salt, pin)).apply()
        isSet = true
        unlocked = true
    }

    fun clear() {
        prefs.edit().remove(KEY_SALT).remove(KEY_HASH).apply()
        isSet = false
    }

    fun tryUnlock(pin: String): Boolean {
        val ok = hash(prefs.getString(KEY_SALT, "").orEmpty(), pin) == prefs.getString(KEY_HASH, null)
        if (ok) unlocked = true
        return ok
    }

    fun lock() {
        unlocked = false
    }

    /** Màn nào làm yếu được việc chặn thì cần mã: hai tab Danh sách và Cài đặt, cùng các màn gỡ/đổi mở từ Trang chủ. */
    fun isProtected(tab: Tab, top: Route?): Boolean = tab != Tab.HOME || when (top) {
        null, Route.BlockedCalls, Route.AddBlock, Route.ScanGuide, is Route.Suggestions, is Route.Done -> false
        else -> true
    }

    internal fun hash(salt: String, pin: String): String =
        MessageDigest.getInstance("SHA-256").digest((salt + pin).toByteArray()).joinToString("") { "%02x".format(it) }

    private const val KEY_SALT = "pinSalt"
    private const val KEY_HASH = "pinHash"
}

/** Hỏi mã PIN trước khi vào màn được khoá. */
@Composable
fun PinUnlockScreen(onBack: () -> Unit, onUnlocked: () -> Unit = {}) {
    var wrong by remember { mutableStateOf(false) }
    PinPad(
        title = L("Nhập mã PIN"),
        hint = L("Cần mã PIN để đổi cài đặt và danh sách chặn."),
        error = if (wrong) L("Sai mã PIN. Hãy thử lại.") else null,
        backTitle = L("Trang chủ"),
        onBack = onBack,
    ) { pin ->
        if (PinLock.tryUnlock(pin)) onUnlocked() else wrong = true
    }
}

/** Đặt hoặc đổi mã: nhập hai lần cho chắc. */
@Composable
fun SetPinScreen() {
    var first by remember { mutableStateOf<String?>(null) }
    var mismatch by remember { mutableStateOf(false) }
    PinPad(
        title = if (first == null) L("Đặt mã PIN") else L("Nhập lại mã PIN"),
        hint = L("Hãy ghi lại mã này. Quên mã thì phải cài lại ứng dụng."),
        error = if (mismatch) L("Hai mã không khớp. Hãy nhập lại.") else null,
        backTitle = L("Cài đặt"),
        onBack = { Router.pop() },
    ) { pin ->
        when (first) {
            null -> { first = pin; mismatch = false }
            pin -> { PinLock.set(pin); Router.pop() }
            else -> { first = null; mismatch = true }
        }
    }
}

@Composable
private fun PinPad(title: String, hint: String, error: String?, backTitle: String, onBack: () -> Unit, onComplete: (String) -> Unit) {
    var pin by remember { mutableStateOf("") }
    ScreenScaffold {
        BackLink(backTitle, onBack)
        ScreenTitle(title)
        Text(hint, style = CSFont.Body, color = CSColor.TextSecondary)
        Row(
            Modifier.fillMaxWidth().padding(vertical = 12.dp)
                .semantics { contentDescription = "${pin.length}/${PinLock.LENGTH}" },
            horizontalArrangement = Arrangement.spacedBy(18.dp, androidx.compose.ui.Alignment.CenterHorizontally),
        ) {
            repeat(PinLock.LENGTH) { i ->
                Box(
                    Modifier.size(20.dp).clip(CircleShape)
                        .then(if (i < pin.length) Modifier.background(CSColor.Text) else Modifier.border(2.dp, CSColor.Chevron, CircleShape))
                )
            }
        }
        if (error != null) ErrorBox(error)
        Keypad(allowX = false) { k ->
            when {
                k == 'D' -> pin = pin.dropLast(1)
                k.isDigit() -> {
                    val next = pin + k
                    if (next.length == PinLock.LENGTH) { pin = ""; onComplete(next) } else pin = next
                }
            }
        }
    }
}
