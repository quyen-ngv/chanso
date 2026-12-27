package buzz.livyatan.chanso.ui.screens

import androidx.compose.foundation.border
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.IosShare
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import buzz.livyatan.chanso.BuildConfig
import buzz.livyatan.chanso.data.BlockStore
import buzz.livyatan.chanso.data.CommunityApi
import buzz.livyatan.chanso.data.CommunityListDetail
import buzz.livyatan.chanso.data.CommunityListSummary
import buzz.livyatan.chanso.data.CommunityStats
import buzz.livyatan.chanso.data.CommunitySubmission
import buzz.livyatan.chanso.data.CommunityUpdater
import buzz.livyatan.chanso.i18n.L
import buzz.livyatan.chanso.i18n.fmt
import buzz.livyatan.chanso.i18n.fmtDate
import buzz.livyatan.chanso.model.BlockPattern
import buzz.livyatan.chanso.model.InstalledCommunityList
import buzz.livyatan.chanso.model.CommunityTag
import buzz.livyatan.chanso.model.Country
import buzz.livyatan.chanso.ui.DoneJob
import buzz.livyatan.chanso.ui.Route
import buzz.livyatan.chanso.ui.Router
import buzz.livyatan.chanso.ui.components.BackLink
import buzz.livyatan.chanso.ui.components.BadgeTone
import buzz.livyatan.chanso.ui.components.CSBadge
import buzz.livyatan.chanso.ui.components.ConfirmDialog
import buzz.livyatan.chanso.ui.components.CheckRow
import buzz.livyatan.chanso.ui.components.ChevronIcon
import buzz.livyatan.chanso.ui.components.ErrorBox
import buzz.livyatan.chanso.ui.components.HintBox
import buzz.livyatan.chanso.ui.components.InfoDialog
import buzz.livyatan.chanso.ui.components.LargeButton
import buzz.livyatan.chanso.ui.components.LineDivider
import buzz.livyatan.chanso.ui.components.LoadingCard
import buzz.livyatan.chanso.ui.components.MediumButton
import buzz.livyatan.chanso.ui.components.PhoneText
import buzz.livyatan.chanso.ui.components.ScreenScaffold
import buzz.livyatan.chanso.ui.components.ScreenTitle
import buzz.livyatan.chanso.ui.components.SectionHeader
import buzz.livyatan.chanso.ui.components.SmallButton
import buzz.livyatan.chanso.ui.components.StatusIcon
import buzz.livyatan.chanso.ui.components.TagChip
import buzz.livyatan.chanso.ui.components.TagLabels
import buzz.livyatan.chanso.ui.components.TextLink
import buzz.livyatan.chanso.ui.components.Tone
import buzz.livyatan.chanso.ui.components.VerificationBadges
import buzz.livyatan.chanso.ui.components.csCard
import buzz.livyatan.chanso.ui.theme.CSColor
import buzz.livyatan.chanso.ui.theme.CSFont
import buzz.livyatan.chanso.ui.theme.CSRadius
import buzz.livyatan.chanso.ui.theme.digits
import kotlinx.coroutines.launch

// MARK: Danh sách cộng đồng

@Composable
fun CommunityScreen() {
    val data by BlockStore.data.collectAsState()
    val country = Country.byCode(data.countryCode) ?: Country.VIETNAM
    val scope = rememberCoroutineScope()
    var lists by remember { mutableStateOf<List<CommunityListSummary>>(emptyList()) }
    var loading by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var busyId by remember { mutableStateOf<String?>(null) }
    var filter by remember { mutableStateOf<CommunityTag?>(null) }
    var toRemove by remember { mutableStateOf<InstalledCommunityList?>(null) }

    suspend fun load() {
        loading = true
        error = null
        try {
            lists = CommunityApi.lists(country.code)
        } catch (e: Exception) {
            error = e.message
        } finally {
            loading = false
        }
    }

    fun install(id: String) {
        busyId = id
        scope.launch {
            try {
                val detail = CommunityApi.list(id)
                CommunityUpdater.install(detail)
                Router.push(Route.Done(DoneJob(L("Danh sách %s", detail.name))))
            } catch (e: Exception) {
                error = e.message
            } finally {
                busyId = null
            }
        }
    }

    LaunchedEffect(country.code) { load() }

    val availableTags = CommunityTag.entries.filter { tag -> lists.any { tag in it.tagList } }
    fun matches(tags: List<CommunityTag>) = filter?.let { it in tags } ?: true
    val shownInstalled = data.communityLists.filter { inst -> matches(lists.firstOrNull { it.id == inst.id }?.tagList ?: emptyList()) }
    val shownAvailable = lists.filter { s -> data.communityLists.none { it.id == s.id } && matches(s.tagList) }

    ScreenScaffold(footer = {
        LargeButton(L("Chia sẻ danh sách của tôi"), onClick = { Router.push(Route.Share) }, tone = Tone.Outline, icon = Icons.Filled.IosShare)
    }) {
        BackLink(L("Trang chính")) { Router.pop() }
        ScreenTitle(L("Danh sách cộng đồng"))
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(L("Người dùng khác chia sẻ."), style = CSFont.Body, color = CSColor.TextSecondary, modifier = Modifier.weight(1f))
            SmallButton(country.localizedName, onClick = { Router.push(Route.CountryPicker) }, tone = Tone.BlueTint, icon = Icons.Filled.KeyboardArrowDown)
        }

        if (availableTags.isNotEmpty()) {
            Row(
                Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                TagChip(L("Tất cả"), isOn = filter == null) { filter = null }
                availableTags.forEach { tag -> TagChip(tag.label, isOn = filter == tag, icon = tag.icon) { filter = if (filter == tag) null else tag } }
            }
        }

        if (loading && lists.isEmpty()) LoadingCard(L("Đang tải danh sách…"))

        error?.let { msg ->
            Column(Modifier.csCard(border = CSColor.Red), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(L("Chưa tải được"), style = CSFont.Subheading, color = CSColor.Red)
                Text(msg, style = CSFont.Secondary, color = CSColor.TextSecondary)
                MediumButton(L("Thử lại"), onClick = { scope.launch { load() } })
            }
        }

        // Danh sách đã cài luôn hiện trước, kể cả khi không có mạng.
        shownInstalled.forEach { inst ->
            val remote = lists.firstOrNull { it.id == inst.id }
            val hasUpdate = (remote?.version ?: inst.version) > inst.version
            Column(Modifier.csCard(padding = 18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(
                    Modifier.fillMaxWidth().clickable(role = Role.Button) {
                        Router.push(Route.CommunityDetail(remote ?: CommunityListSummary(
                            id = inst.id, name = inst.name, countryCode = inst.countryCode,
                            patternCount = inst.patterns.size, version = inst.version,
                        )))
                    },
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Text(inst.name, style = CSFont.Subheading, color = CSColor.Text, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
                    ChevronIcon()
                    androidx.compose.foundation.layout.Spacer(Modifier.weight(1f))
                    CSBadge(L("Đang dùng"), BadgeTone.Green)
                }
                Text(
                    if (hasUpdate) L("%d dãy số · có bản mới", inst.patterns.size)
                    else L("%d dãy số · cập nhật %s", inst.patterns.size, fmtDate(inst.updatedAt)),
                    style = CSFont.Secondary.digits(), color = CSColor.TextSecondary,
                )
                remote?.let { TagLabels(it.tagList) }
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    if (hasUpdate) {
                        MediumButton(L("Cập nhật"), onClick = { install(inst.id) }, icon = Icons.Filled.Refresh,
                            loading = busyId == inst.id, enabled = busyId == null, modifier = Modifier.weight(2f))
                        MediumButton(L("Gỡ"), onClick = { toRemove = inst }, tone = Tone.RedTint, modifier = Modifier.weight(1f))
                    } else {
                        MediumButton(L("Gỡ"), onClick = { toRemove = inst }, tone = Tone.RedTint)
                    }
                }
            }
        }

        shownAvailable.forEach { s ->
            Column(Modifier.csCard(padding = 18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Column(
                    Modifier.fillMaxWidth().clickable(role = Role.Button) { Router.push(Route.CommunityDetail(s)) },
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(s.name, style = CSFont.Subheading, color = CSColor.Text, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
                        ChevronIcon()
                    }
                    Text(
                        L("%d dãy số · %s số · %s người dùng", s.patternCount, fmt(s.numberCount), fmt(s.userCount)),
                        style = CSFont.Secondary.digits(), color = CSColor.TextSecondary, maxLines = 1, overflow = TextOverflow.Ellipsis,
                    )
                    TagLabels(s.tagList, stats = s.stats)
                }
                MediumButton(
                    if (busyId == s.id) L("Đang tải…") else L("Tải về và dùng"),
                    onClick = { install(s.id) }, enabled = busyId == null,
                )
            }
        }

        val f = filter
        if (f != null && shownInstalled.isEmpty() && shownAvailable.isEmpty() && lists.isNotEmpty()) {
            Column(Modifier.csCard(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(L("Chưa có danh sách nhóm %s", f.label), style = CSFont.Subheading, color = CSColor.Text)
                TextLink(L("Xem tất cả"), onClick = { filter = null })
            }
        }

        if (!loading && error == null && lists.isEmpty() && data.communityLists.isEmpty()) {
            Column(Modifier.csCard(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(L("Chưa có danh sách cho %s", country.localizedName), style = CSFont.Subheading, color = CSColor.Text)
                Text(L("Bạn có thể là người đầu tiên chia sẻ."), style = CSFont.Secondary, color = CSColor.TextSecondary)
            }
        }
    }

    toRemove?.let { l ->
        ConfirmDialog(
            title = L("Gỡ danh sách này?"),
            message = l.name + "\n" + L("Các số trong danh sách này sẽ gọi được đến bạn trở lại."),
            confirm = L("Gỡ"),
            onConfirm = { BlockStore.removeCommunity(l.id); toRemove = null },
            onDismiss = { toRemove = null },
        )
    }
}

// MARK: Chi tiết một danh sách

@Composable
fun CommunityDetailScreen(summary: CommunityListSummary) {
    val data by BlockStore.data.collectAsState()
    val scope = rememberCoroutineScope()
    val country = Country.byCode(summary.countryCode) ?: BlockStore.country
    val installed = data.communityLists.firstOrNull { it.id == summary.id }
    var patterns by remember { mutableStateOf<List<String>?>(null) }
    var detail by remember { mutableStateOf<CommunityListDetail?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var confirmRemove by remember { mutableStateOf(false) }

    suspend fun load() {
        error = null
        try {
            val d = CommunityApi.list(summary.id, preview = true)
            detail = d
            patterns = CommunityUpdater.validPatterns(d, country)
        } catch (e: Exception) {
            if (installed != null) patterns = installed.patterns else error = e.message
        }
    }

    fun install() {
        busy = true
        scope.launch {
            try {
                val d = CommunityApi.list(summary.id)
                CommunityUpdater.install(d)
                Router.push(Route.Done(DoneJob(L("Danh sách %s", d.name))))
            } catch (e: Exception) {
                error = e.message
            } finally {
                busy = false
            }
        }
    }

    LaunchedEffect(summary.id) { load() }

    val list = patterns
    val total = list?.sumOf { BlockPattern.create(it, country.code).expandedCount } ?: 0L
    val stats: Map<String, CommunityStats> = remember(detail) { detail?.normalizedPatternStats ?: emptyMap() }

    ScreenScaffold(footer = {
        if (installed != null) {
            LargeButton(if (busy) L("Đang tải…") else L("Cập nhật danh sách"), onClick = ::install, enabled = !busy && list != null)
            TextLink(L("Gỡ khỏi máy"), onClick = { confirmRemove = true })
        } else {
            LargeButton(if (busy) L("Đang tải…") else L("Tải về và dùng"), onClick = ::install, enabled = !busy && list != null)
        }
    }) {
        BackLink(L("Cộng đồng")) { Router.pop() }
        ScreenTitle(summary.name)
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(
                L("%d dãy số · %s người dùng", list?.size ?: summary.patternCount, fmt(summary.userCount)),
                style = CSFont.Body.digits(), color = CSColor.TextSecondary, maxLines = 1, overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f),
            )
            if (installed != null) CSBadge(L("Đang dùng"), BadgeTone.Green)
        }
        TagLabels(detail?.tagList ?: summary.tagList, background = CSColor.Card)

        val err = error
        when {
            err != null -> Column(Modifier.csCard(border = CSColor.Red), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(L("Chưa tải được"), style = CSFont.Subheading, color = CSColor.Red)
                Text(err, style = CSFont.Secondary, color = CSColor.TextSecondary)
                MediumButton(L("Thử lại"), onClick = { scope.launch { load() } })
            }
            list != null -> {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    SectionHeader(L("Các dãy số sẽ chặn"))
                    Column(Modifier.csCard(padding = 0.dp)) {
                        list.forEachIndexed { i, raw ->
                            val p = BlockPattern.create(raw, country.code)
                            Column(Modifier.padding(horizontal = 20.dp, vertical = 14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    PhoneText(p.display, modifier = Modifier.weight(1f))
                                    Text(L("%s số", fmt(p.expandedCount)), style = CSFont.Secondary.digits(), color = CSColor.TextSecondary)
                                }
                                stats[p.raw]?.let { st -> Row { VerificationBadges(st) } }
                            }
                            if (i < list.lastIndex) LineDivider()
                        }
                    }
                }
                Row(Modifier.csCard(padding = 16.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(L("Tổng cộng"), style = CSFont.Secondary, color = CSColor.TextSecondary, modifier = Modifier.weight(1f))
                    Text(L("%s số", fmt(total)), style = CSFont.Subheading.digits(), color = CSColor.Text)
                }
                detail?.sources?.takeIf { it.isNotEmpty() }?.let { sources ->
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        SectionHeader(L("Nguồn"))
                        Column(Modifier.csCard(padding = 0.dp)) {
                            sources.forEachIndexed { i, src ->
                                Column(Modifier.padding(horizontal = 20.dp, vertical = 14.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                    Text(src.title.ifBlank { src.url }, style = CSFont.BodySemibold, color = CSColor.Text)
                                    Text(hostOf(src.url), style = CSFont.Small, color = CSColor.TextSecondary)
                                }
                                if (i < sources.lastIndex) LineDivider()
                            }
                        }
                    }
                }
            }
            else -> LoadingCard(L("Đang tải nội dung…"))
        }
    }

    if (confirmRemove && installed != null) {
        ConfirmDialog(
            title = L("Gỡ danh sách này?"),
            message = installed.name + "\n" + L("Các số trong danh sách này sẽ gọi được đến bạn trở lại."),
            confirm = L("Gỡ"),
            onConfirm = {
                confirmRemove = false
                BlockStore.removeCommunity(installed.id)
                Router.push(Route.Done(DoneJob(installed.name, isRemoval = true)))
            },
            onDismiss = { confirmRemove = false },
        )
    }
}

private fun hostOf(url: String): String =
    runCatching { java.net.URI(url).host?.removePrefix("www.") }.getOrNull() ?: url

// MARK: Chia sẻ danh sách

/** Cùng giới hạn MAX_NAME của máy chủ (server/src/api.js). */
private const val MAX_NAME_LENGTH = 80

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ShareScreen() {
    val data by BlockStore.data.collectAsState()
    val scope = rememberCoroutineScope()
    val items = remember { data.patterns.filter { it.isPattern } + data.patterns.filter { !it.isPattern } }
    val selected = remember { mutableStateListOf<String>().apply { addAll(items.map { it.id }) } }
    val tags = remember { mutableStateListOf<CommunityTag>() }
    var name by remember { mutableStateOf("") }
    var sending by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var sent by remember { mutableStateOf(false) }

    val chosen = items.filter { it.id in selected }
    val trimmed = name.trim().replace(Regex("\\s+"), " ")
    val canSend = chosen.isNotEmpty() && trimmed.isNotEmpty() && tags.isNotEmpty()
    val allSelected = items.isNotEmpty() && selected.size == items.size

    fun send() {
        if (!canSend) return
        sending = true
        error = null
        scope.launch {
            try {
                CommunityApi.submit(
                    CommunitySubmission(
                        name = trimmed,
                        countryCode = BlockStore.country.code,
                        patterns = chosen.map { it.raw },
                        appVersion = "android-" + BuildConfig.VERSION_NAME,
                        tags = CommunityTag.entries.filter { it in tags }.map { it.raw },
                        origins = chosen.associate { p ->
                            p.raw to when {
                                p.source == BlockPattern.SOURCE_SUGGESTION -> "scan"
                                p.source.startsWith(BlockPattern.COMMUNITY_PREFIX) -> "community"
                                else -> "manual"
                            }
                        },
                    )
                )
                sent = true
            } catch (e: Exception) {
                error = e.message
            } finally {
                sending = false
            }
        }
    }

    ScreenScaffold(footer = {
        LargeButton(if (sending) L("Đang gửi…") else L("Gửi lên để duyệt"), onClick = ::send, enabled = canSend && !sending)
    }) {
        BackLink(L("Cộng đồng")) { Router.pop() }
        ScreenTitle(L("Chia sẻ danh sách"))

        Row(Modifier.csCard(), horizontalArrangement = Arrangement.spacedBy(16.dp), verticalAlignment = Alignment.CenterVertically) {
            StatusIcon(Icons.Filled.IosShare, CSColor.Blue, CSColor.BlueTint)
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(L("%d dãy số và %d số", chosen.count { it.isPattern }, chosen.count { !it.isPattern }), style = CSFont.Subheading, color = CSColor.Text)
                Text(L("Sẽ gửi lên để người khác dùng"), style = CSFont.Body, color = CSColor.TextSecondary)
            }
        }

        if (items.isNotEmpty()) {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    SectionHeader(L("Chọn mục muốn chia sẻ"), modifier = Modifier.weight(1f))
                    TextLink(if (allSelected) L("Bỏ chọn tất cả") else L("Chọn tất cả"), style = CSFont.SecondarySemibold, onClick = {
                        selected.clear()
                        if (!allSelected) selected.addAll(items.map { it.id })
                    })
                }
                Column(Modifier.csCard(padding = 0.dp)) {
                    items.forEachIndexed { i, p ->
                        val on = p.id in selected
                        CheckRow(on, onToggle = { if (on) selected.remove(p.id) else selected.add(p.id) },
                            modifier = Modifier.heightIn(min = 64.dp).padding(horizontal = 18.dp, vertical = 10.dp)) {
                            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                PhoneText(p.display)
                                if (p.isPattern) Text(L("%s số", fmt(p.expandedCount)), style = CSFont.Small, color = CSColor.TextSecondary)
                            }
                        }
                        if (i < items.lastIndex) LineDivider()
                    }
                }
            }
        }

        Text(L("Tên danh sách"), style = CSFont.Body, color = CSColor.Text)
        val shape = RoundedCornerShape(CSRadius.Input)
        BasicTextField(
            value = name,
            onValueChange = { name = it.take(MAX_NAME_LENGTH) },
            singleLine = true,
            textStyle = CSFont.Subheading.copy(color = CSColor.Text),
            cursorBrush = SolidColor(CSColor.Blue),
            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences, imeAction = ImeAction.Done),
            modifier = Modifier.fillMaxWidth().height(64.dp).clip(shape).background(CSColor.Card)
                .border(2.dp, if (name.isEmpty()) CSColor.SwitchOff else CSColor.Blue, shape),
            decorationBox = { inner ->
                Row(Modifier.padding(horizontal = 20.dp), verticalAlignment = Alignment.CenterVertically) {
                    androidx.compose.foundation.layout.Box(Modifier.weight(1f)) {
                        if (name.isEmpty()) Text(L("Ví dụ: Bảo hiểm"), style = CSFont.Subheading, color = CSColor.Chevron)
                        inner()
                    }
                }
            },
        )

        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(L("Nhóm cuộc gọi"), style = CSFont.Body, color = CSColor.Text)
                Text(L("Chọn ít nhất 1 nhóm, chọn được nhiều nhóm."), style = CSFont.Secondary, color = CSColor.TextSecondary)
            }
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                CommunityTag.entries.forEach { tag ->
                    TagChip(tag.label, isOn = tag in tags, icon = tag.icon) { if (tag in tags) tags.remove(tag) else tags.add(tag) }
                }
            }
        }

        HintBox(L("Có người xem trước khi đăng"), L("Quản trị viên duyệt trong khoảng 1 ngày rồi mới hiện cho mọi người."))

        Row(Modifier.csCard(padding = 14.dp), horizontalArrangement = Arrangement.spacedBy(14.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(Icons.Filled.Lock, contentDescription = null, tint = CSColor.Green, modifier = Modifier.size(24.dp))
            Text(L("Chỉ gửi các số bạn đã tick chọn."), style = CSFont.Secondary, color = CSColor.TextSecondary)
        }

        error?.let { ErrorBox(it) }
    }

    if (sent) {
        InfoDialog(
            title = L("Đã gửi"),
            message = L("Cảm ơn bạn. Danh sách sẽ hiện cho mọi người sau khi được duyệt."),
            button = L("Xong"),
            onClose = { sent = false; Router.pop() },
        )
    }
}
