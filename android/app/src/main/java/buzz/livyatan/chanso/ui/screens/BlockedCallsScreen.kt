package buzz.livyatan.chanso.ui.screens

import buzz.livyatan.chanso.ui.components.SmallButton
import buzz.livyatan.chanso.data.BlockStore
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import buzz.livyatan.chanso.data.BlockLog
import buzz.livyatan.chanso.data.BlockReason
import buzz.livyatan.chanso.data.BlockedCall
import buzz.livyatan.chanso.data.CallMatcher
import buzz.livyatan.chanso.i18n.L
import buzz.livyatan.chanso.i18n.fmtDateTime
import buzz.livyatan.chanso.model.Country
import buzz.livyatan.chanso.ui.PinLock
import buzz.livyatan.chanso.ui.PinUnlockScreen
import buzz.livyatan.chanso.ui.Router
import buzz.livyatan.chanso.ui.components.BackLink
import buzz.livyatan.chanso.ui.components.ConfirmDialog
import buzz.livyatan.chanso.ui.components.LineDivider
import buzz.livyatan.chanso.ui.components.MediumButton
import buzz.livyatan.chanso.ui.components.PhoneText
import buzz.livyatan.chanso.ui.components.ScreenScaffold
import buzz.livyatan.chanso.ui.components.ScreenTitle
import buzz.livyatan.chanso.ui.components.Tone
import buzz.livyatan.chanso.ui.components.csCard
import buzz.livyatan.chanso.ui.theme.CSColor
import buzz.livyatan.chanso.ui.theme.CSFont

/** Số đã chặn để hiện: số ẩn ghi chữ, số trong nước tách nhóm, số nước ngoài dạng +mã nước. */
fun blockedNumberText(call: BlockedCall): String {
    if (call.number.isBlank()) return L("Số ẩn")
    return CallMatcher.display(call.number, Country.byCode(call.countryCode) ?: Country.VIETNAM)
}

/** Vì sao bị chặn, ví dụ "Khớp dãy 0241 234 xxx". */
fun blockedReasonText(call: BlockedCall): String = when (call.reason) {
    BlockReason.International.code -> L("Cuộc gọi quốc tế")
    BlockReason.Hidden.code -> L("Số ẩn")
    BlockReason.Unknown.code -> L("Số lạ, đã tắt chuông")
    else -> {
        val country = Country.byCode(call.countryCode) ?: Country.VIETNAM
        if ('x' in call.reason) L("Khớp dãy %s", country.format(call.reason)) else L("Số trong danh sách chặn")
    }
}

/** Nhật ký cuộc gọi Chanso đã từ chối. Chỉ lưu trên máy này. */
@Composable
fun BlockedCallsScreen() {
    val calls by BlockLog.calls.collectAsState()
    val data by BlockStore.data.collectAsState()
    var confirmClear by remember { mutableStateOf(false) }
    val week = BlockLog.countSince(calls, System.currentTimeMillis() - BlockLog.WEEK)
    // Cho một số gọi là nới lỏng việc chặn: đang khoá thì hỏi mã PIN trước.
    var allowAfterPin by remember { mutableStateOf<String?>(null) }
    allowAfterPin?.let { number ->
        PinUnlockScreen(onBack = { allowAfterPin = null }) { BlockStore.allow(number); allowAfterPin = null }
        return
    }

    ScreenScaffold {
        BackLink(L("Trang chủ")) { Router.pop() }
        ScreenTitle(L("Cuộc gọi đã chặn"))

        if (calls.isEmpty()) {
            Column(Modifier.csCard(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(L("Chưa chặn cuộc gọi nào"), style = CSFont.Subheading, color = CSColor.Text)
                Text(
                    L("Khi số trong danh sách chặn gọi đến, Chanso từ chối cuộc gọi và ghi lại ở đây."),
                    style = CSFont.Secondary, color = CSColor.TextSecondary,
                )
            }
        } else {
            Text(
                L("%d cuộc gọi trong 7 ngày qua, %d tất cả.", week, calls.size),
                style = CSFont.Body, color = CSColor.TextSecondary,
            )
            Column(Modifier.csCard(padding = 0.dp)) {
                calls.forEachIndexed { i, call ->
                    Row(
                        Modifier.fillMaxWidth().heightIn(min = 72.dp).padding(start = 20.dp, end = 16.dp, top = 14.dp, bottom = 14.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            PhoneText(blockedNumberText(call))
                            Text(blockedReasonText(call), style = CSFont.Small, color = CSColor.TextSecondary)
                            Text(fmtDateTime(call.at), style = CSFont.Small, color = CSColor.TextSecondary)
                        }
                        // Chặn nhầm thì gỡ ngay tại đây: số vào danh sách luôn cho gọi, qua được mọi quy tắc.
                        if (call.number.isNotBlank()) {
                            if (CallMatcher.toE164(call.number, BlockStore.country) in data.allowList) {
                                Text(L("Luôn cho gọi"), style = CSFont.Small, color = CSColor.Green)
                            } else {
                                SmallButton(L("Cho số này gọi"), onClick = { if (PinLock.locked) allowAfterPin = call.number else BlockStore.allow(call.number) }, tone = Tone.BlueText)
                            }
                        }
                    }
                    if (i < calls.lastIndex) LineDivider()
                }
            }
            MediumButton(L("Xoá nhật ký"), onClick = { confirmClear = true }, tone = Tone.RedTint)
        }

        Row(
            Modifier.csCard(padding = 14.dp),
            horizontalArrangement = Arrangement.spacedBy(14.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Icon(Icons.Filled.Lock, contentDescription = null, tint = CSColor.Green, modifier = Modifier.size(24.dp))
            Text(
                L("Nhật ký chỉ lưu trên máy này. Số đã lưu trong danh bạ không bị chặn nên không có ở đây."),
                style = CSFont.Secondary, color = CSColor.TextSecondary,
            )
        }
    }

    if (confirmClear) {
        ConfirmDialog(
            title = L("Xoá nhật ký?"),
            message = L("Danh sách cuộc gọi đã chặn sẽ bị xoá. Danh sách chặn của bạn vẫn giữ nguyên."),
            confirm = L("Xoá"),
            onConfirm = { BlockLog.clear(); confirmClear = false },
            onDismiss = { confirmClear = false },
        )
    }
}
