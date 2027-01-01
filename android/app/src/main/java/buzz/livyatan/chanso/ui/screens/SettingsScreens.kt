package buzz.livyatan.chanso.ui.screens

import androidx.compose.foundation.layout.Spacer
import buzz.livyatan.chanso.model.BlockData
import androidx.compose.material3.rememberTimePickerState
import androidx.compose.material3.TimePicker
import androidx.compose.material3.TimePickerDefaults
import androidx.compose.material3.TextButton
import androidx.compose.material3.RadioButton
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.AlertDialog
import java.util.Calendar
import android.text.format.DateFormat
import android.Manifest
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Error
import androidx.compose.material.icons.filled.Language
import androidx.compose.material.icons.filled.NotificationsActive
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Shield
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import buzz.livyatan.chanso.BuildConfig
import buzz.livyatan.chanso.data.Billing
import buzz.livyatan.chanso.data.BlockStore
import buzz.livyatan.chanso.data.TrialManager
import buzz.livyatan.chanso.i18n.AppLanguage
import buzz.livyatan.chanso.i18n.L
import buzz.livyatan.chanso.i18n.Lang
import buzz.livyatan.chanso.model.Country
import buzz.livyatan.chanso.reminders.Reminders
import buzz.livyatan.chanso.screening.CallBlocking
import buzz.livyatan.chanso.ui.AppState
import buzz.livyatan.chanso.ui.PinLock
import buzz.livyatan.chanso.ui.Route
import buzz.livyatan.chanso.ui.Router
import buzz.livyatan.chanso.ui.TabScreen
import buzz.livyatan.chanso.ui.components.BackLink
import buzz.livyatan.chanso.ui.components.ChevronIcon
import buzz.livyatan.chanso.ui.components.LargeButton
import buzz.livyatan.chanso.ui.components.LineDivider
import buzz.livyatan.chanso.ui.components.MediumButton
import buzz.livyatan.chanso.ui.components.ScreenScaffold
import buzz.livyatan.chanso.ui.components.ScreenTitle
import buzz.livyatan.chanso.ui.components.SectionHeader
import buzz.livyatan.chanso.ui.components.StatusIcon
import buzz.livyatan.chanso.ui.components.StepRow
import buzz.livyatan.chanso.ui.components.ToggleRow
import buzz.livyatan.chanso.ui.components.Tone
import buzz.livyatan.chanso.ui.components.csCard
import buzz.livyatan.chanso.ui.rememberEnableCallBlocking
import buzz.livyatan.chanso.ui.theme.CSColor
import buzz.livyatan.chanso.ui.theme.CSFont
import buzz.livyatan.chanso.ui.theme.CSRadius
import kotlinx.coroutines.launch

private const val PRIVACY_URL = "https://chanso.livyatan.buzz/privacy"

@Composable
fun SettingsScreen() {
    val enabled by CallBlocking.enabled.collectAsState()
    val purchased by Billing.isPurchased.collectAsState()
    val busy by Billing.busy.collectAsState()
    val lastError by Billing.lastError.collectAsState()
    val price by Billing.price.collectAsState()
    val data by BlockStore.data.collectAsState()
    @Suppress("UNUSED_VARIABLE") val tick = AppState.tick
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    val enable = rememberEnableCallBlocking()
    val displayPrice = price ?: Billing.displayPrice
    val country = Country.byCode(data.countryCode) ?: Country.VIETNAM

    TabScreen {
        ScreenTitle(L("Cài đặt"))

        if (enabled) {
            Row(Modifier.csCard(), horizontalArrangement = Arrangement.spacedBy(14.dp), verticalAlignment = Alignment.CenterVertically) {
                StatusIcon(Icons.Filled.Shield, CSColor.Green, CSColor.GreenTint)
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(L("Đã bật chặn cuộc gọi"), style = CSFont.Subheading, color = CSColor.Green)
                    Text(L("Chanso đang là ứng dụng chặn cuộc gọi của máy."), style = CSFont.Secondary, color = CSColor.TextSecondary)
                }
            }
        } else {
            Column(Modifier.csCard(padding = 18.dp, border = CSColor.Red), verticalArrangement = Arrangement.spacedBy(14.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(14.dp), verticalAlignment = Alignment.CenterVertically) {
                    StatusIcon(Icons.Filled.Error, CSColor.Red, CSColor.RedTint)
                    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text(L("Chưa bật chặn cuộc gọi"), style = CSFont.Subheading, color = CSColor.Red)
                        Text(L("Điện thoại cần bạn cho phép một lần."), style = CSFont.Secondary, color = CSColor.TextSecondary)
                    }
                }
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    StepRow(1, L("Bấm nút **Bật chặn cuộc gọi** bên dưới"), compact = true)
                    StepRow(2, L("Trong hộp thoại, chọn **Chanso**"), compact = true)
                    StepRow(3, L("Bấm **Đặt làm mặc định**"), compact = true)
                }
                LargeButton(L("Bật chặn cuộc gọi"), onClick = enable, tone = Tone.Red)
            }
        }

        Column(Modifier.csCard(padding = 0.dp)) {
            // Biểu tượng quả địa cầu để người đang kẹt ở ngôn ngữ không đọc được vẫn tìm ra dòng này.
            SettingRow(L("Ngôn ngữ"), null, onClick = { Router.push(Route.LanguagePicker) }) {
                Icon(Icons.Filled.Language, contentDescription = null, tint = CSColor.Blue, modifier = Modifier.size(24.dp))
                Text(Lang.current.nativeName, style = CSFont.Body, color = CSColor.TextSecondary, maxLines = 1, overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.widthIn(max = 170.dp))
                ChevronIcon()
            }
            LineDivider()

            if (purchased) {
                SettingRow(L("Bản đầy đủ"), L("Đã mua, cảm ơn bạn.")) {
                    Icon(Icons.Filled.Check, contentDescription = null, tint = CSColor.Green, modifier = Modifier.size(26.dp))
                }
            } else {
                SettingRow(
                    L("Mua bản đầy đủ"),
                    if (TrialManager.isActive) L("Còn %d ngày dùng thử · trả một lần %s", TrialManager.daysLeft, displayPrice)
                    else L("Hết dùng thử · trả một lần %s", displayPrice),
                    onClick = { Router.showPaywall = true },
                ) { ChevronIcon() }
                LineDivider()
                SettingRow(
                    L("Đã mua? Khôi phục"),
                    lastError,
                    subtitleColor = CSColor.Red,
                    onClick = if (busy == null) ({ scope.launch { Billing.restore() }; Unit }) else null,
                ) {
                    if (busy == Billing.Action.RESTORE) CircularProgressIndicator(color = CSColor.Blue, strokeWidth = 3.dp, modifier = Modifier.size(24.dp))
                }
            }
            LineDivider()
            SettingRow(L("Quốc gia"), L("Dãy số và cộng đồng theo nước này"), onClick = { Router.push(Route.CountryPicker) }) {
                Text(country.localizedName, style = CSFont.Body, color = CSColor.TextSecondary, maxLines = 1, overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.widthIn(max = 170.dp))
                ChevronIcon()
            }
        }

        ExtraBlockingCard(data, country.dialCode)

        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            SectionHeader(L("Khoá cài đặt"))
            Column(Modifier.csCard(padding = 0.dp)) {
                SettingRow(
                    if (PinLock.isSet) L("Đổi mã PIN") else L("Đặt mã PIN"),
                    L("Cần mã PIN để đổi cài đặt và danh sách chặn."),
                    onClick = { Router.push(Route.SetPin) },
                ) { ChevronIcon() }
                if (PinLock.isSet) {
                    LineDivider()
                    SettingRow(L("Tắt mã PIN"), null, onClick = { PinLock.clear() })
                }
            }
        }

        if (!purchased) ReminderSettingsCard()

        // Google Play bắt buộc có đường dẫn chính sách ngay trong app.
        Column(Modifier.csCard(padding = 0.dp)) {
            SettingRow(L("Chính sách quyền riêng tư"), null, onClick = {
                val url = PRIVACY_URL + if (Lang.current == AppLanguage.VIETNAMESE) "#vi" else "#en"
                // Máy không có trình duyệt thì bỏ qua, không làm app văng.
                runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) }
            }) { ChevronIcon() }
        }

        Text(
            "Chanso ${BuildConfig.VERSION_NAME}",
            style = CSFont.Small, color = CSColor.TextSecondary, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth(),
        )
    }
}

@Composable
private fun SettingRow(
    title: String,
    subtitle: String?,
    subtitleColor: androidx.compose.ui.graphics.Color = CSColor.TextSecondary,
    onClick: (() -> Unit)? = null,
    trailing: @Composable androidx.compose.foundation.layout.RowScope.() -> Unit = {},
) {
    Row(
        Modifier.fillMaxWidth().heightIn(min = 72.dp)
            .then(if (onClick != null) Modifier.clickable(role = Role.Button, onClick = onClick) else Modifier)
            .padding(horizontal = 20.dp, vertical = 16.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(title, style = CSFont.BodySemibold, color = CSColor.Text)
            if (!subtitle.isNullOrEmpty()) Text(subtitle, style = CSFont.Secondary, color = subtitleColor)
        }
        trailing()
    }
}

/** Công tắc nhắc trước khi hết dùng thử. Android 13+ phải xin quyền thông báo; bị chặn hẳn thì mở Cài đặt của app. */
@Composable
private fun ReminderSettingsCard() {
    val context = LocalContext.current
    var on by remember { mutableStateOf(Reminders.isOn(context) && Reminders.hasPermission(context)) }
    val permission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) {
            Reminders.setOn(context, true)
            on = true
        } else {
            context.startActivity(
                Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                    .putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            )
        }
    }
    Column(Modifier.csCard(padding = 0.dp)) {
        ToggleRow(L("Thông báo"), L("Nhắc 1 ngày trước và lúc hết dùng thử."), checked = on, onCheckedChange = { want ->
            if (want && !Reminders.hasPermission(context) && Build.VERSION.SDK_INT >= 33) {
                permission.launch(Manifest.permission.POST_NOTIFICATIONS)
            } else {
                Reminders.setOn(context, want)
                on = want
            }
        })
    }
}

/**
 * Chặn thêm ngoài danh sách: mọi cuộc gọi quốc tế, và số ẩn. Mặc định tắt.
 * Android không đưa số trong danh bạ cho app chặn, nên người thân ở nước ngoài đã lưu số vẫn gọi được.
 */
@Composable
private fun ExtraBlockingCard(data: BlockData, dialCode: String) {
    val context = LocalContext.current
    var pickStart by remember { mutableStateOf(false) }
    var pickEnd by remember { mutableStateOf(false) }
    var pickMinutes by remember { mutableStateOf(false) }
    fun clock(minutes: Int): String {
        val cal = Calendar.getInstance().apply { set(Calendar.HOUR_OF_DAY, minutes / 60); set(Calendar.MINUTE, minutes % 60) }
        return DateFormat.getTimeFormat(context).format(cal.time)
    }
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        SectionHeader(L("Số lạ"))
        Column(Modifier.csCard(padding = 0.dp)) {
            ToggleRow(
                L("Chỉ người quen mới đổ chuông"),
                L("Số ngoài danh bạ sẽ không đổ chuông, vẫn hiện là cuộc gọi nhỡ."),
                checked = data.silenceUnknown,
                onCheckedChange = { BlockStore.setSilenceUnknown(it) },
            )
            LineDivider()
            ToggleRow(
                L("Giờ yên tĩnh"),
                L("Trong khung giờ này, chỉ người quen mới đổ chuông."),
                checked = data.quietHours,
                onCheckedChange = { BlockStore.setQuietHours(it) },
            )
            if (data.quietHours) {
                SettingRow(L("Bắt đầu"), null, onClick = { pickStart = true }) {
                    Text(clock(data.quietStart), style = CSFont.BodySemibold, color = CSColor.Blue)
                    ChevronIcon()
                }
                SettingRow(L("Kết thúc"), null, onClick = { pickEnd = true }) {
                    Text(clock(data.quietEnd), style = CSFont.BodySemibold, color = CSColor.Blue)
                    ChevronIcon()
                }
            }
            LineDivider()
            ToggleRow(
                L("Gọi lại thì đổ chuông"),
                L("Số lạ gọi lại ngay sẽ đổ chuông."),
                checked = data.repeatRings,
                onCheckedChange = { BlockStore.setRepeatRings(it) },
            )
            if (data.repeatRings) {
                SettingRow(L("Trong vòng"), null, onClick = { pickMinutes = true }) {
                    Text(L("%d phút", data.repeatMinutes), style = CSFont.BodySemibold, color = CSColor.Blue)
                    ChevronIcon()
                }
            }
        }
        Spacer(Modifier.height(14.dp))
        SectionHeader(L("Chặn thêm"))
        Column(Modifier.csCard(padding = 0.dp)) {
            ToggleRow(
                L("Cuộc gọi từ nước ngoài"),
                L("Mọi số có mã nước khác +%s.", dialCode),
                checked = data.blockInternational,
                onCheckedChange = { BlockStore.setBlockInternational(it) },
            )
            LineDivider()
            ToggleRow(
                L("Số ẩn"),
                L("Cuộc gọi không hiện số."),
                checked = data.blockHidden,
                onCheckedChange = { BlockStore.setBlockHidden(it) },
            )
        }
    }

    if (pickStart) TimeDialog(L("Bắt đầu"), data.quietStart, { BlockStore.setQuietTimes(it, data.quietEnd); pickStart = false }) { pickStart = false }
    if (pickEnd) TimeDialog(L("Kết thúc"), data.quietEnd, { BlockStore.setQuietTimes(data.quietStart, it); pickEnd = false }) { pickEnd = false }
    if (pickMinutes) {
        AlertDialog(
            onDismissRequest = { pickMinutes = false },
            title = { Text(L("Gọi lại thì đổ chuông"), style = CSFont.Subheading, color = CSColor.Text) },
            text = {
                Column {
                    REPEAT_MINUTE_CHOICES.forEach { m ->
                        Row(
                            Modifier.fillMaxWidth().heightIn(min = 52.dp)
                                .selectable(selected = m == data.repeatMinutes, role = Role.RadioButton) {
                                    BlockStore.setRepeatMinutes(m)
                                    pickMinutes = false
                                },
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            RadioButton(selected = m == data.repeatMinutes, onClick = null)
                            Text(L("%d phút", m), style = CSFont.Body, color = CSColor.Text)
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { pickMinutes = false }) { Text(L("Giữ nguyên"), style = CSFont.BodySemibold, color = CSColor.Blue) }
            },
            containerColor = CSColor.Card,
        )
    }
}

/** Các lựa chọn cho "gọi lại trong bao nhiêu phút thì đổ chuông". */
private val REPEAT_MINUTE_CHOICES = listOf(3, 5, 10, 15)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun TimeDialog(title: String, minutes: Int, onPick: (Int) -> Unit, onDismiss: () -> Unit) {
    val state = rememberTimePickerState(minutes / 60, minutes % 60, DateFormat.is24HourFormat(LocalContext.current))
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(title, style = CSFont.Subheading, color = CSColor.Text) },
        text = {
            // Màu theo bảng của app thay cho tím mặc định của Material.
            TimePicker(state, colors = TimePickerDefaults.colors(
                containerColor = CSColor.Card,
                clockDialColor = CSColor.Background,
                selectorColor = CSColor.Blue,
                timeSelectorSelectedContainerColor = CSColor.BlueTint,
                timeSelectorSelectedContentColor = CSColor.Blue,
                timeSelectorUnselectedContainerColor = CSColor.Background,
                timeSelectorUnselectedContentColor = CSColor.Text,
                periodSelectorSelectedContainerColor = CSColor.BlueTint,
                periodSelectorSelectedContentColor = CSColor.Blue,
                periodSelectorUnselectedContentColor = CSColor.TextSecondary,
            ))
        },
        confirmButton = {
            TextButton(onClick = { onPick(state.hour * 60 + state.minute) }) { Text(L("Xong"), style = CSFont.BodySemibold, color = CSColor.Blue) }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text(L("Giữ nguyên"), style = CSFont.BodySemibold, color = CSColor.Blue) }
        },
        containerColor = CSColor.Card,
    )
}

/**
 * Lời mời bật nhắc, hiện một lần ở màn "Đã chặn xong" (lúc người dùng vừa thấy app có ích), trước hộp thoại
 * xin quyền của Android. Chỉ khi chưa mua: bản Android chỉ có nhắc hết dùng thử (chưa có thông báo đẩy).
 */
@Composable
fun NotificationInvite() {
    val context = LocalContext.current
    val purchased by Billing.isPurchased.collectAsState()
    var handled by remember { mutableStateOf(Reminders.inviteHandled(context) || Reminders.isOn(context)) }
    val permission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        Reminders.setOn(context, granted)
        handled = true
    }
    if (purchased || handled) return
    Column(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(CSRadius.Card)).background(CSColor.Background).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(Icons.Filled.NotificationsActive, contentDescription = null, tint = CSColor.Blue, modifier = Modifier.size(26.dp))
            Text(L("Bật thông báo"), style = CSFont.BodySemibold, color = CSColor.Text)
        }
        Text(L("Nhắc bạn 1 ngày trước khi hết dùng thử, để chặn số không bị ngưng bất ngờ."), style = CSFont.Secondary, color = CSColor.TextSecondary)
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            MediumButton(L("Để sau"), onClick = { Reminders.setInviteHandled(context); handled = true }, tone = Tone.BlueTint, modifier = Modifier.weight(1f))
            MediumButton(L("Bật"), onClick = {
                if (Build.VERSION.SDK_INT >= 33 && !Reminders.hasPermission(context)) {
                    permission.launch(Manifest.permission.POST_NOTIFICATIONS)
                } else {
                    Reminders.setOn(context, true)
                    handled = true
                }
            }, modifier = Modifier.weight(1f))
        }
    }
}

/** Chọn ngôn ngữ: mỗi ngôn ngữ ghi bằng chính tiếng đó để ai cũng nhận ra tiếng của mình. */
@Composable
fun LanguagePickerScreen() {
    ScreenScaffold {
        BackLink(L("Cài đặt")) { Router.pop() }
        ScreenTitle(L("Ngôn ngữ"))
        Column(Modifier.csCard(padding = 0.dp)) {
            AppLanguage.entries.forEachIndexed { i, lang ->
                val selected = Lang.current == lang
                Row(
                    Modifier.fillMaxWidth().heightIn(min = 60.dp)
                        .selectable(selected = selected, role = Role.RadioButton) { Lang.set(lang); Router.pop() }
                        .padding(horizontal = 20.dp, vertical = 16.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Text(lang.nativeName, style = if (selected) CSFont.BodySemibold else CSFont.Body,
                        color = if (selected) CSColor.Blue else CSColor.Text, maxLines = 1, modifier = Modifier.weight(1f))
                    if (selected) Icon(Icons.Filled.Check, contentDescription = null, tint = CSColor.Blue, modifier = Modifier.size(24.dp))
                }
                if (i < AppLanguage.entries.lastIndex) LineDivider()
            }
        }
    }
}

@Composable
fun CountryPickerScreen() {
    var query by remember { mutableStateOf("") }
    val data by BlockStore.data.collectAsState()
    val all = remember(data.countryCode, Lang.current) { Country.sorted(data.countryCode) }
    val q = query.trim()
    val list = if (q.isEmpty()) all else all.filter {
        it.localizedName.contains(q, ignoreCase = true) || it.dialCode.startsWith(q.removePrefix("+")) || it.code.equals(q, ignoreCase = true)
    }

    ScreenScaffold {
        BackLink(L("Quay lại")) { Router.pop() }
        ScreenTitle(L("Quốc gia"))
        Text(
            L("Chọn nước bạn đang dùng số điện thoại. Dãy số, cách tách số và danh sách cộng đồng sẽ theo nước này."),
            style = CSFont.Body, color = CSColor.TextSecondary,
        )
        val shape = RoundedCornerShape(CSRadius.Input)
        Row(
            Modifier.fillMaxWidth().height(52.dp).clip(shape).background(CSColor.Card)
                .border(2.dp, if (query.isEmpty()) CSColor.SwitchOff else CSColor.Blue, shape)
                .padding(horizontal = 20.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Icon(Icons.Filled.Search, contentDescription = null, tint = CSColor.Chevron, modifier = Modifier.size(24.dp))
            BasicTextField(
                value = query,
                onValueChange = { query = it },
                singleLine = true,
                textStyle = CSFont.Body.copy(color = CSColor.Text),
                cursorBrush = SolidColor(CSColor.Blue),
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done, autoCorrectEnabled = false),
                modifier = Modifier.weight(1f),
                decorationBox = { inner ->
                    if (query.isEmpty()) Text(L("Tìm tên nước hoặc mã"), style = CSFont.Body, color = CSColor.TextSecondary)
                    inner()
                },
            )
        }
        Column(Modifier.csCard(padding = 0.dp)) {
            list.forEachIndexed { i, c ->
                Row(
                    Modifier.fillMaxWidth().heightIn(min = 60.dp)
                        .selectable(selected = c.code == data.countryCode, role = Role.RadioButton) { BlockStore.setCountry(c); Router.pop() }
                        .padding(horizontal = 20.dp, vertical = 16.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Text(c.localizedName, style = CSFont.Body, color = CSColor.Text, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                    Text("+${c.dialCode}", style = CSFont.Secondary, color = CSColor.TextSecondary)
                    if (c.code == data.countryCode) Icon(Icons.Filled.Check, contentDescription = null, tint = CSColor.Blue, modifier = Modifier.size(24.dp))
                }
                if (i < list.lastIndex) LineDivider()
            }
            if (list.isEmpty()) {
                Text(L("Không có nước nào khớp."), style = CSFont.Body, color = CSColor.TextSecondary, modifier = Modifier.padding(20.dp))
            }
        }
    }
}
