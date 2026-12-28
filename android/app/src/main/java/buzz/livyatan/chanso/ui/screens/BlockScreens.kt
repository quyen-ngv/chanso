package buzz.livyatan.chanso.ui.screens

import buzz.livyatan.chanso.data.CallMatcher
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.Backspace
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Error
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import buzz.livyatan.chanso.data.BlockStore
import buzz.livyatan.chanso.data.CommunityListSummary
import buzz.livyatan.chanso.i18n.L
import buzz.livyatan.chanso.i18n.fmt
import buzz.livyatan.chanso.model.BlockPattern
import buzz.livyatan.chanso.model.InstalledCommunityList
import buzz.livyatan.chanso.screening.CallBlocking
import buzz.livyatan.chanso.ui.DoneJob
import buzz.livyatan.chanso.ui.Route
import buzz.livyatan.chanso.ui.Router
import buzz.livyatan.chanso.ui.Tab
import buzz.livyatan.chanso.ui.TabScreen
import buzz.livyatan.chanso.ui.components.BackLink
import buzz.livyatan.chanso.ui.components.ConfirmDialog
import buzz.livyatan.chanso.ui.components.LargeButton
import buzz.livyatan.chanso.ui.components.LineDivider
import buzz.livyatan.chanso.ui.components.PhoneText
import buzz.livyatan.chanso.ui.components.ScreenScaffold
import buzz.livyatan.chanso.ui.components.ScreenTitle
import buzz.livyatan.chanso.ui.components.SectionHeader
import buzz.livyatan.chanso.ui.components.SmallButton
import buzz.livyatan.chanso.ui.components.StatusIcon
import buzz.livyatan.chanso.ui.components.StepRow
import buzz.livyatan.chanso.ui.components.TextLink
import buzz.livyatan.chanso.ui.components.Tone
import buzz.livyatan.chanso.ui.components.csCard
import buzz.livyatan.chanso.ui.components.csHint
import buzz.livyatan.chanso.ui.rememberEnableCallBlocking
import buzz.livyatan.chanso.ui.theme.CSColor
import buzz.livyatan.chanso.ui.theme.CSFont
import buzz.livyatan.chanso.ui.theme.CSRadius
import buzz.livyatan.chanso.ui.theme.CSSpacing
import buzz.livyatan.chanso.ui.theme.digits

// MARK: Chặn số mới

private enum class HintTone { NORMAL, WARNING, BLOCKED }

/** Ngưỡng cảnh báo "dãy rộng": từ 100.000 số trở lên gợi ý thu hẹp. */
private const val WIDE_THRESHOLD = 100_000L

@Composable
fun AddBlockScreen(allow: Boolean = false) {
    // `allow`: thêm số vào danh sách luôn cho gọi, chỉ nhận một số cụ thể.
    var isPattern by remember { mutableStateOf(!allow) }
    var raw by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }
    val country = BlockStore.country

    val s = BlockPattern.normalize(raw)
    val (title, detail, tone) = run {
        if (s.isEmpty() && allow) {
            return@run Triple(L("Ví dụ: 0111 123 456"), L("Số này sẽ luôn gọi được đến bạn, kể cả khi nằm trong dãy bị chặn."), HintTone.NORMAL)
        }
        if (s.isEmpty()) {
            return@run if (isPattern) {
                Triple(L("Ví dụ: 0241 234 xxx"), L("Chặn mọi số bắt đầu bằng 0241 234, tổng 1.000 số."), HintTone.NORMAL)
            } else {
                Triple(L("Ví dụ: 0111 123 456"), L("Chặn đúng một số."), HintTone.NORMAL)
            }
        }
        when (val e = BlockPattern.validate(s, country)) {
            is BlockPattern.ValidationError.BadLength -> return@run Triple(
                L("Gõ tiếp cho đủ số"), L("Số thường dài %d đến %d chữ số.", e.allowed.first, e.allowed.last), HintTone.NORMAL)
            BlockPattern.ValidationError.TooManyWildcards -> return@run Triple(
                L("Nhiều x quá"), L("Nhiều nhất 7 chữ x. Hãy gõ thêm số đầu."), HintTone.BLOCKED)
            null -> Unit
            else -> return@run Triple(L("Chỉ gõ chữ số và x"), "", HintTone.BLOCKED)
        }
        val p = BlockPattern.create(s, country.code)
        if (allow) return@run Triple(L("Luôn cho gọi"), L("Số này sẽ luôn gọi được đến bạn, kể cả khi nằm trong dãy bị chặn."), HintTone.NORMAL)
        if (!p.isPattern) return@run Triple(L("Sẽ chặn đúng số này"), L("Cuộc gọi từ %s sẽ không đổ chuông.", p.display), HintTone.NORMAL)
        val count = p.expandedCount
        if (count >= WIDE_THRESHOLD) {
            return@run Triple(L("Dãy rộng: %s số, dễ chặn nhầm", fmt(count)), L("Gõ thêm 1 số đầu để còn %s số.", fmt(count / 10)), HintTone.WARNING)
        }
        Triple(L("Sẽ chặn mọi số bắt đầu bằng %s", p.displayPrefix), L("Tổng cộng %s số.", fmt(count)), HintTone.NORMAL)
    }
    val isValid = s.isNotEmpty() && BlockPattern.validate(s, country) == null && tone != HintTone.BLOCKED

    fun submit() {
        if (allow) {
            if (BlockStore.allow(raw)) Router.pop()
            return
        }
        try {
            val p = BlockStore.add(raw)
            val summary = if (p.isPattern) L("%s số bắt đầu bằng %s", fmt(p.expandedCount), p.displayPrefix) else L("Số %s", p.display)
            raw = ""
            Router.push(Route.Done(DoneJob(summary)))
        } catch (e: Exception) {
            error = e.message
        }
    }

    ScreenScaffold(footer = {
        LargeButton(
            if (allow) L("Thêm số luôn cho gọi") else if (isPattern) L("Chặn dãy số này") else L("Chặn số này"),
            onClick = ::submit, enabled = isValid,
        )
    }) {
        BackLink(if (allow) L("Danh sách") else L("Trang chủ")) { Router.pop() }
        ScreenTitle(if (allow) L("Thêm số luôn cho gọi") else L("Chặn số mới"))

        // Bộ chọn 2 ngả
        if (!allow) Row(
            Modifier.fillMaxWidth().height(52.dp).clip(RoundedCornerShape(CSRadius.MediumButton)).background(CSColor.Line).padding(4.dp),
            horizontalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            Segment(L("Một số"), selected = !isPattern) { isPattern = false; raw = raw.replace("x", ""); error = null }
            Segment(L("Dãy số"), selected = isPattern) { isPattern = true; error = null }
        }

        Text(
            buzz.livyatan.chanso.ui.components.md(if (isPattern) L("Gõ số đầu, số bất kỳ thì gõ **x**") else L("Gõ đủ số điện thoại")),
            style = CSFont.Body, color = CSColor.TextSecondary,
        )

        // Ô nhập số
        val shown = if (raw.isEmpty()) (if (isPattern) "0241 234 xxx" else "0111 123 456") else country.format(raw)
        Box(
            Modifier.fillMaxWidth().height(64.dp).clip(RoundedCornerShape(CSRadius.Input)).background(CSColor.Card)
                .border(2.dp, if (raw.isEmpty()) CSColor.SwitchOff else CSColor.Blue, RoundedCornerShape(CSRadius.Input))
                .padding(horizontal = 20.dp)
                .semantics { contentDescription = L("Số đang gõ") + ": " + if (raw.isEmpty()) L("trống") else country.format(raw) },
            contentAlignment = Alignment.CenterStart,
        ) {
            PhoneText(shown, style = CSFont.size(26, FontWeight.Bold), color = if (raw.isEmpty()) CSColor.Chevron else CSColor.Text)
        }

        // Ô gợi ý luôn chiếm chỗ cố định để bàn phím không nhảy.
        val err = error
        if (err != null) {
            Text(
                err, style = CSFont.SecondarySemibold, color = CSColor.Red, maxLines = 2,
                modifier = Modifier.heightIn(min = 84.dp).csHint(CSColor.RedTint),
            )
        } else {
            val titleColor = when (tone) { HintTone.BLOCKED -> CSColor.Red; HintTone.WARNING -> CSColor.OrangeText; else -> CSColor.Blue }
            val bg = when (tone) { HintTone.BLOCKED -> CSColor.RedTint; HintTone.WARNING -> CSColor.OrangeTint; else -> CSColor.BlueTint }
            Column(Modifier.heightIn(min = 84.dp).csHint(bg), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(title, style = CSFont.BodySemibold, color = titleColor, maxLines = 2, overflow = TextOverflow.Ellipsis)
                Text(detail, style = CSFont.Secondary, color = CSColor.TextSecondary, maxLines = 2, overflow = TextOverflow.Ellipsis)
            }
        }

        Keypad(allowX = isPattern) { key ->
            error = null
            when (key) {
                'D' -> if (raw.isNotEmpty()) raw = raw.dropLast(1)
                else -> if (raw.length < 16) raw += key
            }
        }
    }
}

@Composable
private fun androidx.compose.foundation.layout.RowScope.Segment(title: String, selected: Boolean, onClick: () -> Unit) {
    Box(
        Modifier.weight(1f).fillMaxHeight().clip(RoundedCornerShape(11.dp))
            .background(if (selected) CSColor.Card else CSColor.Line)
            .selectable(selected = selected, role = Role.Tab, onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            title, style = if (selected) CSFont.size(17, FontWeight.Bold) else CSFont.BodySemibold,
            color = if (selected) CSColor.Blue else CSColor.Text, maxLines = 1,
        )
    }
}

/** Bàn phím số có phím x: phím 52, bo 12, chữ 26/500. Gọi `onKey` với chữ số, 'x' hoặc 'D' (xoá). */
@Composable
fun Keypad(allowX: Boolean, onKey: (Char) -> Unit) {
    val rows = listOf("123", "456", "789", "x0D")
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        rows.forEach { row ->
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                row.forEach { k ->
                    val shape = RoundedCornerShape(CSRadius.SmallButton)
                    val (bg, enabled) = when (k) {
                        'D' -> CSColor.Line to true
                        'x' -> (if (allowX) CSColor.KeyX else CSColor.Line) to allowX
                        else -> CSColor.Card to true
                    }
                    Box(
                        Modifier.weight(1f).height(52.dp).clip(shape).background(bg)
                            .clickable(enabled = enabled, role = Role.Button) { onKey(k) }
                            .semantics {
                                if (k == 'D') contentDescription = L("Xoá một số")
                                if (k == 'x') contentDescription = L("Số bất kỳ")
                            },
                        contentAlignment = Alignment.Center,
                    ) {
                        when (k) {
                            'D' -> Icon(Icons.AutoMirrored.Outlined.Backspace, contentDescription = null, tint = CSColor.Text, modifier = Modifier.size(28.dp))
                            'x' -> Text("x", style = CSFont.size(22, FontWeight.Bold), color = if (allowX) CSColor.Blue else CSColor.Chevron)
                            else -> Text("$k", style = CSFont.size(22, FontWeight.Medium), color = CSColor.Text)
                        }
                    }
                }
            }
        }
    }
}

// MARK: Danh sách chặn

@Composable
fun BlockListScreen() {
    val data by BlockStore.data.collectAsState()
    var toRemove by remember { mutableStateOf<BlockPattern?>(null) }
    var listToRemove by remember { mutableStateOf<InstalledCommunityList?>(null) }
    val patterns = data.patterns.filter { it.isPattern }
    val singles = data.patterns.filter { !it.isPattern }

    TabScreen {
        ScreenTitle(L("Danh sách chặn"))

        if (data.patterns.isEmpty() && data.communityLists.isEmpty()) {
            Column(Modifier.csCard(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(L("Chưa chặn số nào"), style = CSFont.Subheading, color = CSColor.Text)
                Text(L("Bấm Chặn số mới bên dưới, hoặc về Trang chủ để tìm số làm phiền từ ảnh."), style = CSFont.Secondary, color = CSColor.TextSecondary)
            }
        }
        if (patterns.isNotEmpty()) {
            PatternSection(L("Dãy số · %d", patterns.size), patterns, { L("%s số", fmt(it.expandedCount)) }) { toRemove = it }
        }
        if (singles.isNotEmpty()) {
            PatternSection(L("Số cụ thể · %d", singles.size), singles, { null }) { toRemove = it }
        }
        if (data.communityLists.isNotEmpty()) {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                SectionHeader(L("Danh sách cộng đồng · %d", data.communityLists.size))
                Column(Modifier.csCard(padding = 0.dp)) {
                    data.communityLists.forEachIndexed { i, list ->
                        Row(
                            Modifier.fillMaxWidth().heightIn(min = 72.dp).padding(start = 20.dp, end = 16.dp, top = 14.dp, bottom = 14.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            Column(
                                Modifier.weight(1f).clickable(role = Role.Button) {
                                    Router.push(Route.CommunityDetail(CommunityListSummary(
                                        id = list.id, name = list.name, countryCode = list.countryCode,
                                        patternCount = list.patterns.size, version = list.version,
                                    )))
                                },
                                verticalArrangement = Arrangement.spacedBy(2.dp),
                            ) {
                                Text(list.name, style = CSFont.Subheading, color = CSColor.Blue, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                Text(L("%d dãy số", list.patterns.size), style = CSFont.Small, color = CSColor.TextSecondary)
                            }
                            SmallButton(L("Gỡ"), onClick = { listToRemove = list }, tone = Tone.RedText)
                        }
                        if (i < data.communityLists.lastIndex) LineDivider()
                    }
                }
            }
        }
        LargeButton(L("Chặn số mới"), onClick = { Router.push(Route.AddBlock) }, modifier = Modifier.padding(top = 8.dp))

        // Số luôn cho gọi: bác sĩ, ngân hàng, người thân dùng số chưa lưu. Qua được mọi quy tắc chặn và tắt chuông.
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            SectionHeader(L("Luôn cho gọi · %d", data.allowList.size))
            Column(Modifier.csCard(padding = 0.dp)) {
                data.allowList.forEach { e164 ->
                    Row(
                        Modifier.fillMaxWidth().heightIn(min = 72.dp).padding(start = 20.dp, end = 16.dp, top = 14.dp, bottom = 14.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        PhoneText(CallMatcher.display("+$e164", BlockStore.country), modifier = Modifier.weight(1f))
                        SmallButton(L("Gỡ"), onClick = { BlockStore.removeAllowed(e164) }, tone = Tone.RedText)
                    }
                    LineDivider()
                }
                Column(Modifier.padding(start = 20.dp, end = 20.dp, top = 16.dp, bottom = 8.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(
                        L("Số này sẽ luôn gọi được đến bạn, kể cả khi nằm trong dãy bị chặn."),
                        style = CSFont.Secondary, color = CSColor.TextSecondary,
                    )
                    TextLink(L("Thêm số luôn cho gọi"), onClick = { Router.push(Route.AddAllowed) })
                }
            }
        }
    }

    toRemove?.let { p ->
        ConfirmDialog(
            title = L("Bỏ chặn số này?"),
            message = p.display + "\n" + L("Các số này sẽ gọi được đến bạn trở lại."),
            confirm = L("Bỏ chặn"),
            onConfirm = {
                BlockStore.remove(p.id)
                toRemove = null
                Router.push(Route.Done(DoneJob(p.display, isRemoval = true)))
            },
            onDismiss = { toRemove = null },
        )
    }
    listToRemove?.let { l ->
        ConfirmDialog(
            title = L("Gỡ danh sách này?"),
            message = l.name + "\n" + L("Các số trong danh sách này sẽ gọi được đến bạn trở lại."),
            confirm = L("Gỡ"),
            onConfirm = {
                BlockStore.removeCommunity(l.id)
                listToRemove = null
                Router.push(Route.Done(DoneJob(l.name, isRemoval = true)))
            },
            onDismiss = { listToRemove = null },
        )
    }
}

@Composable
private fun PatternSection(
    title: String,
    items: List<BlockPattern>,
    subtitle: (BlockPattern) -> String?,
    onRemove: (BlockPattern) -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        SectionHeader(title)
        Column(Modifier.csCard(padding = 0.dp)) {
            items.forEachIndexed { i, p ->
                Row(
                    Modifier.fillMaxWidth().heightIn(min = 72.dp).padding(start = 20.dp, end = 16.dp, top = 14.dp, bottom = 14.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        PhoneText(p.display)
                        subtitle(p)?.let { Text(it, style = CSFont.Small, color = CSColor.TextSecondary) }
                    }
                    SmallButton(L("Bỏ chặn"), onClick = { onRemove(p) }, tone = Tone.RedText)
                }
                if (i < items.lastIndex) LineDivider()
            }
        }
    }
}

// MARK: Đã chặn xong

/**
 * Màn kết quả. Bản iOS phải "đưa số vào iPhone" (vòng tiến độ) rồi mới xong; trên Android dịch vụ chặn
 * đọc thẳng danh sách nên thay đổi có hiệu lực ngay. Chỉ còn một việc: Chanso phải là ứng dụng chặn cuộc gọi.
 */
@Composable
fun DoneScreen(job: DoneJob) {
    val enabled by CallBlocking.enabled.collectAsState()
    val data by BlockStore.data.collectAsState()
    val enable = rememberEnableCallBlocking()

    if (!enabled && !job.isRemoval) {
        ScreenScaffold(footer = {
            LargeButton(L("Bật chặn cuộc gọi"), onClick = enable, tone = Tone.Red)
            TextLink(L("Để sau"), onClick = { Router.go(Router.tab) })
        }) {
            ScreenTitle(L("Chưa bật chặn cuộc gọi"), modifier = Modifier.padding(top = 36.dp))
            Column(Modifier.csCard(border = CSColor.Red), verticalArrangement = Arrangement.spacedBy(14.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(14.dp), verticalAlignment = Alignment.CenterVertically) {
                    StatusIcon(Icons.Filled.Error, CSColor.Red, CSColor.RedTint)
                    Text(L("Danh sách đã lưu trong app, nhưng điện thoại chưa cho Chanso chặn cuộc gọi."), style = CSFont.Body, color = CSColor.Text, modifier = Modifier.weight(1f))
                }
            }
            Column(Modifier.csCard(), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                StepRow(1, L("Bấm nút **Bật chặn cuộc gọi** bên dưới"), compact = true)
                StepRow(2, L("Trong hộp thoại hiện ra, chọn **Chanso** rồi bấm **Đặt làm mặc định**"), compact = true)
                StepRow(3, L("Quay lại đây, màn này sẽ chuyển sang **Đã chặn xong**"), compact = true)
            }
        }
        return
    }

    ScreenScaffold(
        padding = CSSpacing.WideScreen,
        background = CSColor.Card,
        footer = {
            LargeButton(L("Về trang chính"), onClick = { Router.go(Tab.HOME) })
            TextLink(L("Xem danh sách chặn"), onClick = { Router.go(Tab.LIST) })
        },
    ) {
        Spacer(Modifier.height(24.dp))
        Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
            Box(Modifier.size(160.dp).clip(CircleShape).background(CSColor.GreenTint), contentAlignment = Alignment.Center) {
                Icon(Icons.Filled.Check, contentDescription = null, tint = CSColor.Green, modifier = Modifier.size(90.dp))
            }
        }
        ScreenTitle(
            if (job.isRemoval) L("Đã cập nhật xong") else L("Đã chặn xong"),
            color = CSColor.Green, align = TextAlign.Center, modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
        )
        Text(
            if (job.isRemoval) L("Đã bỏ chặn %s.", job.summary) else L("%s đã vào danh sách chặn.", job.summary),
            style = CSFont.Body, color = CSColor.Text, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth(),
        )
        Text(
            if (job.isRemoval) L("Các số đó gọi đến sẽ đổ chuông trở lại.") else L("Từ giờ các số này gọi đến sẽ không đổ chuông."),
            style = CSFont.Body, color = CSColor.TextSecondary, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth(),
        )
        if (!job.isRemoval) {
            // Android chỉ đưa số không có trong danh bạ cho ứng dụng chặn cuộc gọi.
            Text(
                L("Số đã lưu trong danh bạ vẫn đổ chuông."),
                style = CSFont.Secondary, color = CSColor.TextSecondary, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth(),
            )
        }
        Row(
            Modifier.fillMaxWidth().clip(RoundedCornerShape(CSRadius.Card)).background(CSColor.Background)
                .padding(horizontal = 20.dp, vertical = 16.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(L("Tổng số đang chặn"), style = CSFont.Secondary, color = CSColor.TextSecondary, modifier = Modifier.weight(1f))
            Text(L("%s số", fmt(data.totalExpandedCount)), style = CSFont.Subheading.digits(), color = CSColor.Text)
        }
        if (!job.isRemoval) NotificationInvite()
    }
}
