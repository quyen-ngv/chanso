package buzz.livyatan.chanso.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CallEnd
import androidx.compose.material.icons.filled.Error
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.PhotoLibrary
import androidx.compose.material.icons.filled.Shield
import androidx.compose.material.icons.filled.VerifiedUser
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import buzz.livyatan.chanso.data.Billing
import buzz.livyatan.chanso.data.BlockLog
import buzz.livyatan.chanso.data.BlockReason
import buzz.livyatan.chanso.data.BlockStore
import buzz.livyatan.chanso.data.TrialManager
import buzz.livyatan.chanso.i18n.L
import buzz.livyatan.chanso.ui.components.LineDivider
import buzz.livyatan.chanso.ui.Tab
import buzz.livyatan.chanso.i18n.fmtDateTime
import buzz.livyatan.chanso.screening.CallBlocking
import buzz.livyatan.chanso.ui.AppState
import buzz.livyatan.chanso.ui.Route
import buzz.livyatan.chanso.ui.Router
import buzz.livyatan.chanso.ui.TabScreen
import buzz.livyatan.chanso.ui.components.ChevronIcon
import buzz.livyatan.chanso.ui.components.LargeButton
import buzz.livyatan.chanso.ui.components.PhoneText
import buzz.livyatan.chanso.ui.components.ScreenScaffold
import buzz.livyatan.chanso.ui.components.ScreenTitle
import buzz.livyatan.chanso.ui.components.SectionHeader
import buzz.livyatan.chanso.ui.components.StatusIcon
import buzz.livyatan.chanso.ui.components.StepRow
import buzz.livyatan.chanso.ui.components.TextLink
import buzz.livyatan.chanso.ui.components.csCard
import buzz.livyatan.chanso.ui.rememberEnableCallBlocking
import buzz.livyatan.chanso.ui.theme.CSColor
import buzz.livyatan.chanso.ui.theme.CSFont
import buzz.livyatan.chanso.ui.theme.CSRadius
import buzz.livyatan.chanso.ui.theme.CSSpacing

@Composable
fun WelcomeScreen() {
    val price by Billing.price.collectAsState()
    ScreenScaffold(
        padding = CSSpacing.WideScreen,
        background = CSColor.Card,
        footer = {
            LargeButton(L("Dùng thử 3 ngày miễn phí"), onClick = { AppState.finishOnboarding() })
            Text(
                L("Đủ mọi tính năng trong 3 ngày. Sau đó mua một lần %s, không thu phí hằng tháng.", price ?: Billing.displayPrice),
                style = CSFont.Secondary, color = CSColor.TextSecondary, textAlign = TextAlign.Center,
                modifier = Modifier.fillMaxWidth(),
            )
        },
    ) {
        Column(
            Modifier.fillMaxWidth().padding(top = 48.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(18.dp),
        ) {
            Box(
                Modifier.size(104.dp).clip(RoundedCornerShape(26.dp)).background(CSColor.Blue),
                contentAlignment = Alignment.Center,
            ) {
                Icon(Icons.Filled.VerifiedUser, contentDescription = null, tint = Color.White, modifier = Modifier.size(60.dp))
            }
            Text("Chanso", style = CSFont.size(34, androidx.compose.ui.text.font.FontWeight.ExtraBold), color = CSColor.Text)
            Text(L("Chặn cuộc gọi làm phiền"), style = CSFont.size(19, androidx.compose.ui.text.font.FontWeight.Medium), color = CSColor.TextSecondary)
        }
        Column(Modifier.padding(top = 32.dp), verticalArrangement = Arrangement.spacedBy(22.dp)) {
            StepRow(1, L("Nhập số hoặc dãy số bạn muốn chặn."))
            StepRow(2, L("Chụp màn hình danh sách cuộc gọi, app tự tìm số gọi lặp lại cho bạn."))
            StepRow(3, L("Cho Chanso làm ứng dụng chặn cuộc gọi, chỉ một lần."))
        }
    }
}

@Composable
fun HomeScreen() {
    val data by BlockStore.data.collectAsState()
    val enabled by CallBlocking.enabled.collectAsState()
    val purchased by Billing.isPurchased.collectAsState()
    @Suppress("UNUSED_VARIABLE") val tick = AppState.tick
    val enable = rememberEnableCallBlocking()
    val all = data.allPatterns
    val blockedCalls by BlockLog.calls.collectAsState()
    // Dòng "đã chặn N cuộc" chỉ đếm cuộc bị từ chối, không đếm số lạ chỉ bị tắt chuông.
    val week = BlockLog.countSince(blockedCalls.filter { it.reason != BlockReason.Unknown.code }, System.currentTimeMillis() - BlockLog.WEEK)
    val extras = listOfNotNull(
        L("quốc tế").takeIf { data.blockInternational },
        L("số ẩn").takeIf { data.blockHidden },
        L("tắt chuông số lạ").takeIf { data.silenceUnknown },
    )

    TabScreen {
        ScreenTitle(L("Trang chủ"))

        // Thẻ trạng thái
        Row(
            Modifier.csCard(border = if (enabled) null else CSColor.Red),
            horizontalArrangement = Arrangement.spacedBy(16.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            StatusIcon(
                if (enabled) Icons.Filled.Shield else Icons.Filled.Error,
                color = if (enabled) CSColor.Green else CSColor.Red,
                tint = if (enabled) CSColor.GreenTint else CSColor.RedTint,
            )
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(
                    if (enabled) L("Đang bảo vệ") else L("Chưa bật chặn cuộc gọi"),
                    style = CSFont.size(20, androidx.compose.ui.text.font.FontWeight.Bold),
                    color = if (enabled) CSColor.Green else CSColor.Red,
                    maxLines = 1, overflow = TextOverflow.Ellipsis,
                )
                Text(
                    (listOf(L("Đã chặn %d dãy số và %d số", all.count { it.isPattern }, all.count { !it.isPattern })) + extras)
                        .joinToString(" · "),
                    style = CSFont.Body, color = CSColor.TextSecondary,
                )
                if (enabled && week > 0) {
                    Text(L("Đã chặn %d cuộc gọi trong 7 ngày qua", week), style = CSFont.SecondarySemibold, color = CSColor.Green)
                }
                if (!enabled) {
                    TextLink(L("Bật ngay"), onClick = enable)
                } else if (!purchased) {
                    TextLink(
                        L("Còn %d ngày dùng thử · Mua ngay", TrialManager.daysLeft),
                        onClick = { Router.showPaywall = true },
                        style = CSFont.SecondarySemibold,
                        maxLines = 2,
                    )
                }
            }
        }

        Tile(Icons.Filled.PhotoLibrary, L("Tìm số làm phiền"), L("Từ ảnh chụp màn hình cuộc gọi"), primary = true) {
            Router.push(Route.ScanGuide)
        }
        Tile(Icons.Filled.CallEnd, L("Chặn số"), L("Nhập số hoặc dãy số"), primary = false) {
            Router.push(Route.AddBlock)
        }

        Row(
            Modifier.clip(RoundedCornerShape(CSRadius.Card)).clickable(role = Role.Button) { Router.push(Route.Community) }
                .csCard(padding = 16.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(18.dp),
        ) {
            Icon(Icons.Filled.Groups, contentDescription = null, tint = CSColor.Blue, modifier = Modifier.size(40.dp))
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(L("Danh sách cộng đồng"), style = CSFont.Subheading, color = CSColor.Text, maxLines = 2, overflow = TextOverflow.Ellipsis)
                Text(L("Tải về dùng ngay"), style = CSFont.Secondary, color = CSColor.TextSecondary)
            }
            ChevronIcon()
        }

        // Lịch sử cuộc gọi đã bị chặn: vài cuộc mới nhất, bấm để xem hết.
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            SectionHeader(L("Cuộc gọi đã chặn"))
            Column(Modifier.csCard(padding = 0.dp)) {
                if (blockedCalls.isEmpty()) {
                    Text(L("Chưa chặn cuộc gọi nào"), style = CSFont.Body, color = CSColor.TextSecondary, modifier = Modifier.padding(20.dp))
                }
                blockedCalls.take(HOME_PREVIEW).forEach { call ->
                    Column(
                        Modifier.fillMaxWidth().heightIn(min = 56.dp).padding(horizontal = 20.dp, vertical = 12.dp),
                        verticalArrangement = Arrangement.spacedBy(2.dp),
                    ) {
                        PhoneText(blockedNumberText(call))
                        Text(blockedReasonText(call) + " · " + fmtDateTime(call.at), style = CSFont.Small, color = CSColor.TextSecondary)
                    }
                    LineDivider()
                }
                if (blockedCalls.isNotEmpty()) SeeAllRow { Router.push(Route.BlockedCalls) }
            }
        }

        // Đang chặn những số nào: vài dòng đầu (số tự thêm trước, rồi đến danh sách cộng đồng), bấm để sang tab Danh sách.
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            SectionHeader(L("Số đang chặn"))
            Column(Modifier.csCard(padding = 0.dp)) {
                if (all.isEmpty()) {
                    Text(L("Chưa chặn số nào"), style = CSFont.Body, color = CSColor.TextSecondary, modifier = Modifier.padding(20.dp))
                }
                all.take(HOME_PREVIEW).forEach { p ->
                    Row(
                        Modifier.fillMaxWidth().heightIn(min = 56.dp).padding(horizontal = 20.dp, vertical = 12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        PhoneText(p.display)
                        // Số từ danh sách cộng đồng ghi tên danh sách; số tự thêm ghi loại.
                        Text(
                            data.communityLists.firstOrNull { it.id == p.communityListId }?.name
                                ?: if (p.isPattern) L("Dãy số") else L("Một số"),
                            style = CSFont.Secondary, color = CSColor.TextSecondary, maxLines = 1, overflow = TextOverflow.Ellipsis,
                            textAlign = TextAlign.End, modifier = Modifier.weight(1f),
                        )
                    }
                    LineDivider()
                }
                if (all.isNotEmpty()) SeeAllRow { Router.go(Tab.LIST) }
            }
        }
    }
}

/** Số dòng xem trước của mỗi mục ở Trang chủ. */
private const val HOME_PREVIEW = 5

@Composable
private fun SeeAllRow(onClick: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().heightIn(min = 52.dp).clickable(role = Role.Button, onClick = onClick).padding(horizontal = 20.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(L("Xem tất cả"), style = CSFont.BodySemibold, color = CSColor.Blue, modifier = Modifier.weight(1f))
        ChevronIcon()
    }
}


@Composable
private fun Tile(icon: ImageVector, title: String, subtitle: String, primary: Boolean, onClick: () -> Unit) {
    val fg = if (primary) Color.White else CSColor.Text
    Row(
        Modifier.fillMaxWidth().heightIn(min = 88.dp).clip(RoundedCornerShape(CSRadius.Card))
            .background(if (primary) CSColor.Blue else CSColor.Card)
            .clickable(role = Role.Button, onClick = onClick)
            .padding(horizontal = 20.dp, vertical = 16.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(icon, contentDescription = null, tint = if (primary) Color.White else CSColor.Blue, modifier = Modifier.size(40.dp))
        Spacer(Modifier.width(18.dp))
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(title, style = CSFont.Subheading, color = fg, maxLines = 2, overflow = TextOverflow.Ellipsis)
            Text(subtitle, style = CSFont.Secondary, color = if (primary) Color.White.copy(alpha = 0.92f) else CSColor.TextSecondary)
        }
        Icon(
            Icons.AutoMirrored.Filled.KeyboardArrowRight, contentDescription = null,
            tint = if (primary) Color.White else CSColor.Chevron, modifier = Modifier.size(30.dp),
        )
    }
}
