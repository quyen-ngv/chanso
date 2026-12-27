package buzz.livyatan.chanso.ui.screens

import androidx.activity.compose.LocalActivity
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.VerifiedUser
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import buzz.livyatan.chanso.data.Billing
import buzz.livyatan.chanso.data.BlockLog
import buzz.livyatan.chanso.data.TrialManager
import buzz.livyatan.chanso.i18n.L
import buzz.livyatan.chanso.i18n.fmtDateTime
import buzz.livyatan.chanso.ui.Router
import buzz.livyatan.chanso.ui.components.LargeButton
import buzz.livyatan.chanso.ui.components.LineDivider
import buzz.livyatan.chanso.ui.components.ScreenScaffold
import buzz.livyatan.chanso.ui.components.ScreenTitle
import buzz.livyatan.chanso.ui.components.TextLink
import buzz.livyatan.chanso.ui.theme.CSColor
import buzz.livyatan.chanso.ui.theme.CSFont
import buzz.livyatan.chanso.ui.theme.CSSpacing
import buzz.livyatan.chanso.ui.theme.digits
import kotlinx.coroutines.launch

/** Màn mua một lần, phủ lên cả app. Hết dùng thử mà chưa mua thì không đóng được. */
@Composable
fun PaywallScreen(canClose: Boolean) {
    val justPurchased by Billing.justPurchased.collectAsState()
    val receipt by Billing.receipt.collectAsState()
    val purchased by Billing.isPurchased.collectAsState()

    // Khôi phục (hoặc mua ở máy khác) thì đóng luôn; mua ngay tại đây thì ở lại màn biên nhận.
    LaunchedEffect(purchased) {
        if (purchased && !Billing.justPurchased.value) Router.showPaywall = false
    }

    Box(
        Modifier.fillMaxSize().background(CSColor.Card)
            // Chặn chạm xuyên xuống màn bên dưới.
            .clickable(interactionSource = remember { MutableInteractionSource() }, indication = null) {}
    ) {
        val r = receipt
        if (justPurchased && r != null) ReceiptView(r) else Paywall(canClose)
    }
}

@Composable
private fun ReceiptView(r: Billing.Receipt) {
    ScreenScaffold(padding = CSSpacing.WideScreen, background = CSColor.Card, footer = {
        LargeButton(L("Xong"), onClick = {
            Billing.justPurchased.value = false
            Router.showPaywall = false
        })
    }) {
        Column(
            Modifier.fillMaxWidth().padding(top = 40.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Box(Modifier.size(104.dp).clip(CircleShape).background(CSColor.GreenTint), contentAlignment = Alignment.Center) {
                Icon(Icons.Filled.Check, contentDescription = null, tint = CSColor.Green, modifier = Modifier.size(56.dp))
            }
            ScreenTitle(L("Mua thành công"), color = CSColor.Green, align = TextAlign.Center)
            Text(
                L("Cảm ơn bạn. Chanso bản đầy đủ đã mở khoá, chặn số không giới hạn."),
                style = CSFont.Body, color = CSColor.TextSecondary, textAlign = TextAlign.Center,
            )
        }
        Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(CSColor.Background)) {
            ReceiptRow(L("Sản phẩm"), r.productName)
            LineDivider()
            ReceiptRow(L("Số tiền"), r.price)
            LineDivider()
            ReceiptRow(L("Ngày mua"), fmtDateTime(r.date))
            LineDivider()
            ReceiptRow(L("Mã giao dịch"), r.orderId)
        }
        Text(
            L("Google Play cũng gửi hoá đơn tới email tài khoản Google của bạn."),
            style = CSFont.Secondary, color = CSColor.TextSecondary, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth(),
        )
    }
}

@Composable
private fun ReceiptRow(title: String, value: String) {
    Row(Modifier.fillMaxWidth().padding(horizontal = 18.dp, vertical = 14.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(title, style = CSFont.Body, color = CSColor.TextSecondary)
        Text(value, style = CSFont.BodySemibold.digits(), color = CSColor.Text, textAlign = TextAlign.End, modifier = Modifier.weight(1f))
    }
}

@Composable
private fun Paywall(canClose: Boolean) {
    val activity = LocalActivity.current
    val scope = rememberCoroutineScope()
    val busy by Billing.busy.collectAsState()
    val lastError by Billing.lastError.collectAsState()
    val price by Billing.price.collectAsState()
    val displayPrice = price ?: Billing.displayPrice
    val trialActive = TrialManager.isActive
    val blockedCount = BlockLog.calls.collectAsState().value.size

    ScreenScaffold(padding = CSSpacing.WideScreen, background = CSColor.Card, footer = {
        LargeButton(
            L("Mua · %s", displayPrice),
            onClick = { activity?.let { scope.launch { Billing.purchase(it) } } },
            enabled = busy == null, loading = busy == Billing.Action.PURCHASE,
        )
        // Hết dùng thử thì màn này khoá app, không vào được Cài đặt nên nút khôi phục phải ở đây.
        if (!trialActive) {
            TextLink(
                L("Đã mua? Khôi phục"), onClick = { scope.launch { Billing.restore() } },
                enabled = busy == null, loading = busy == Billing.Action.RESTORE,
            )
        }
    }) {
        Row(Modifier.fillMaxWidth().height(44.dp), horizontalArrangement = Arrangement.End) {
            if (canClose) {
                Box(
                    Modifier.size(44.dp).clip(CircleShape).background(CSColor.Background)
                        .clickable(role = Role.Button) { Router.showPaywall = false }
                        .semantics { contentDescription = L("Đóng") },
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(Icons.Filled.Close, contentDescription = null, tint = CSColor.Text, modifier = Modifier.size(24.dp))
                }
            }
        }
        Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(14.dp)) {
            Box(Modifier.size(88.dp).clip(RoundedCornerShape(22.dp)).background(CSColor.Blue), contentAlignment = Alignment.Center) {
                Icon(Icons.Filled.VerifiedUser, contentDescription = null, tint = Color.White, modifier = Modifier.size(50.dp))
            }
            ScreenTitle(if (trialActive) L("Chặn không giới hạn") else L("Hết 3 ngày dùng thử"), align = TextAlign.Center)
            Text(displayPrice, style = CSFont.Display.digits(), color = CSColor.Blue)
            Text(L("Trả một lần, dùng mãi.\nKhông thu phí hằng tháng."), style = CSFont.Body, color = CSColor.TextSecondary, textAlign = TextAlign.Center)
            if (blockedCount > 0) {
                Text(L("Chanso đã chặn %d cuộc gọi cho bạn.", blockedCount), style = CSFont.BodySemibold, color = CSColor.Green, textAlign = TextAlign.Center)
            }
        }
        Column(Modifier.padding(top = 12.dp), verticalArrangement = Arrangement.spacedBy(18.dp)) {
            Benefit(L("Chặn không giới hạn số và dãy số làm phiền"))
            Benefit(L("Tìm số làm phiền từ ảnh không giới hạn"))
            Benefit(L("Dùng trên mọi máy Android cùng tài khoản Google"))
            Benefit(L("Không quảng cáo, không gửi dữ liệu đi đâu"))
        }
        Text(
            if (trialActive) L("Hết dùng thử mà chưa mua thì chặn số sẽ tạm ngưng. Danh sách của bạn vẫn được giữ.")
            else L("Chặn số đang tạm ngưng. Mua để bật lại ngay, danh sách của bạn vẫn được giữ."),
            style = CSFont.Secondary, color = CSColor.TextSecondary, textAlign = TextAlign.Center,
            modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(CSColor.Background).padding(12.dp),
        )
        lastError?.let {
            Text(it, style = CSFont.SecondarySemibold, color = CSColor.Red, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
        }
    }
}

@Composable
private fun Benefit(text: String) {
    Row(horizontalArrangement = Arrangement.spacedBy(14.dp), verticalAlignment = Alignment.Top) {
        Icon(Icons.Filled.Check, contentDescription = null, tint = CSColor.Green, modifier = Modifier.size(28.dp))
        Text(text, style = CSFont.Body, color = CSColor.Text)
    }
}
