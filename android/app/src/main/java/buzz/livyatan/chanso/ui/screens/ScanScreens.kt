package buzz.livyatan.chanso.ui.screens

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.PhotoLibrary
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import buzz.livyatan.chanso.data.BlockStore
import buzz.livyatan.chanso.data.DuplicateException
import buzz.livyatan.chanso.data.OcrNumber
import buzz.livyatan.chanso.data.OcrService
import buzz.livyatan.chanso.data.Suggestion
import buzz.livyatan.chanso.data.SuggestionEngine
import buzz.livyatan.chanso.i18n.L
import buzz.livyatan.chanso.i18n.fmt
import buzz.livyatan.chanso.model.BlockPattern
import buzz.livyatan.chanso.ui.DoneJob
import buzz.livyatan.chanso.ui.Route
import buzz.livyatan.chanso.ui.Router
import buzz.livyatan.chanso.ui.components.BackLink
import buzz.livyatan.chanso.ui.components.BadgeTone
import buzz.livyatan.chanso.ui.components.CSBadge
import buzz.livyatan.chanso.ui.components.CheckRow
import buzz.livyatan.chanso.ui.components.ErrorBox
import buzz.livyatan.chanso.ui.components.HintBox
import buzz.livyatan.chanso.ui.components.LargeButton
import buzz.livyatan.chanso.ui.components.LineDivider
import buzz.livyatan.chanso.ui.components.MediumButton
import buzz.livyatan.chanso.ui.components.PhoneText
import buzz.livyatan.chanso.ui.components.ScreenScaffold
import buzz.livyatan.chanso.ui.components.ScreenTitle
import buzz.livyatan.chanso.ui.components.StepRow
import buzz.livyatan.chanso.ui.components.TextLink
import buzz.livyatan.chanso.ui.components.Tone
import buzz.livyatan.chanso.ui.components.csCard
import buzz.livyatan.chanso.ui.theme.CSColor
import buzz.livyatan.chanso.ui.theme.CSFont
import buzz.livyatan.chanso.ui.theme.CSRadius
import kotlinx.coroutines.launch

// MARK: Hướng dẫn chụp màn hình

@Composable
fun ScanGuideScreen() {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var reading by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }

    val picker = rememberLauncherForActivityResult(ActivityResultContracts.PickMultipleVisualMedia(8)) { uris ->
        if (uris.isEmpty()) return@rememberLauncherForActivityResult
        reading = true
        error = null
        scope.launch {
            try {
                val numbers = OcrService.recognize(context, uris, BlockStore.country)
                Router.push(Route.Suggestions(numbers))
            } catch (e: Exception) {
                error = e.message ?: L("Không mở được ảnh.")
            } finally {
                reading = false
            }
        }
    }

    Box {
        ScreenScaffold(footer = {
            LargeButton(
                L("Chọn ảnh đã chụp"),
                onClick = { picker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) },
                enabled = !reading, icon = Icons.Filled.PhotoLibrary,
            )
            Text(
                L("Ảnh chỉ được xử lý trên máy của bạn, không gửi đi đâu."),
                style = CSFont.Secondary, color = CSColor.TextSecondary, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth(),
            )
        }) {
            BackLink(L("Trang chính")) { Router.pop() }
            ScreenTitle(L("Tìm số làm phiền"))
            Text(L("Bạn chụp màn hình nhật ký cuộc gọi, app đọc số từ ảnh."), style = CSFont.Body, color = CSColor.TextSecondary)
            Column(Modifier.csCard(padding = 0.dp)) {
                StepRow(1, L("Mở ứng dụng **Điện thoại**, vào mục **Gần đây** (hoặc **Nhật ký**)."), modifier = Modifier.padding(20.dp))
                LineDivider()
                StepRow(2, L("Chọn **Cuộc gọi nhỡ** nếu có. Muốn chặn cả số đã nghe mà làm phiền thì để **Tất cả**."), modifier = Modifier.padding(20.dp))
                LineDivider()
                StepRow(3, L("Chụp màn hình: bấm cùng lúc **nút nguồn** và **nút giảm âm lượng**."), modifier = Modifier.padding(20.dp))
            }
            HintBox(L("Chụp nhiều ảnh cũng được"), L("Danh sách dài thì cuộn xuống chụp tiếp. App gộp các ảnh lại."))
            error?.let { ErrorBox(it) }
        }
        if (reading) {
            Box(
                Modifier.fillMaxSize().background(Color.Black.copy(alpha = 0.25f))
                    .clickable(interactionSource = remember { MutableInteractionSource() }, indication = null) {},
                contentAlignment = Alignment.Center,
            ) {
                Column(
                    Modifier.clip(RoundedCornerShape(CSRadius.Card)).background(CSColor.Card).padding(32.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(16.dp),
                ) {
                    CircularProgressIndicator(color = CSColor.Blue, modifier = Modifier.size(44.dp))
                    Text(L("Đang đọc số từ ảnh…"), style = CSFont.BodySemibold, color = CSColor.Text)
                }
            }
        }
    }
}

// MARK: Gợi ý chặn

private data class CoveredGroup(val raw: String, val source: String, val count: Int)

private class Analysis(val suggestions: List<Suggestion>, val covered: List<CoveredGroup>, val singles: List<OcrNumber>)

/** Gợi ý chặn, số trong ảnh đã bị chặn sẵn (gom theo dãy đang chặn), và số chỉ gọi 1 lần để tự tích chọn. */
private fun analyze(numbers: List<OcrNumber>): Analysis {
    val country = BlockStore.country
    val found = SuggestionEngine.suggest(numbers, country, BlockStore::isBlocked)
    val data = BlockStore.data.value
    val all = data.allPatterns
    val groups = linkedMapOf<String, CoveredGroup>()
    for (n in numbers) {
        val p = all.firstOrNull { it.matches(n.typed) } ?: continue
        val listName = p.communityListId?.let { id -> data.communityLists.firstOrNull { it.id == id }?.name }
        val source = if (listName != null) L("Danh sách %s", listName) else L("Bạn tự thêm")
        val g = groups[p.raw] ?: CoveredGroup(p.raw, source, 0)
        groups[p.raw] = g.copy(count = g.count + 1)
    }
    val covered = groups.values.sortedWith(compareByDescending<CoveredGroup> { it.count }.thenBy { it.raw })
    val grouped = found.flatMap { it.members }.toSet()
    val singles = numbers.filter { it.count < 2 && it.typed !in grouped && !BlockStore.isBlocked(it.typed) }.sortedBy { it.typed }
    return Analysis(found, covered, singles)
}

@Composable
fun SuggestionsScreen(numbers: List<OcrNumber>) {
    val country = BlockStore.country
    val initial = remember { analyze(numbers) }
    val pending = remember { mutableStateListOf(*initial.suggestions.toTypedArray()) }
    val blocked = remember { mutableStateListOf<Suggestion>() }
    val singles = remember { mutableStateListOf(*initial.singles.toTypedArray()) }
    val selectedSingles = remember { mutableStateListOf<String>() }
    val covered = initial.covered
    var blockedSinglesCount by remember { mutableIntStateOf(0) }
    var error by remember { mutableStateOf<String?>(null) }
    val coveredCount = covered.sumOf { it.count }

    fun block(s: Suggestion) {
        try {
            BlockStore.add(s.raw, BlockPattern.SOURCE_SUGGESTION)
            pending.remove(s); blocked.add(s); error = null
        } catch (e: DuplicateException) {
            pending.remove(s); blocked.add(s)
        } catch (e: Exception) {
            error = e.message
        }
    }

    /** Chặn các số gọi 1 lần đã tích; trả về false nếu có lỗi để giữ người dùng ở lại màn này. */
    fun blockSelectedSingles(): Boolean {
        for (n in singles.toList()) {
            if (n.typed !in selectedSingles) continue
            try {
                BlockStore.add(n.typed, BlockPattern.SOURCE_SUGGESTION)
            } catch (_: DuplicateException) {
            } catch (e: Exception) {
                error = e.message
                return false
            }
            selectedSingles.remove(n.typed)
            singles.remove(n)
            blockedSinglesCount++
        }
        return true
    }

    fun finish() {
        val groups = blocked.size
        val summary = when {
            blockedSinglesCount == 0 -> L("%d nhóm số làm phiền", groups)
            groups == 0 -> L("%d số làm phiền", blockedSinglesCount)
            else -> L("%d nhóm và %d số làm phiền", groups, blockedSinglesCount)
        }
        Router.push(Route.Done(DoneJob(summary)))
    }

    fun blockAll() {
        pending.toList().forEach { block(it) }
        if (pending.isEmpty() && blockSelectedSingles()) finish()
    }

    ScreenScaffold(footer = {
        when {
            pending.isNotEmpty() -> {
                val title = when {
                    selectedSingles.isEmpty() && pending.size == 1 -> L("Chặn nhóm này")
                    selectedSingles.isEmpty() -> L("Chặn cả %d nhóm", pending.size)
                    else -> L("Chặn %d nhóm và %d số", pending.size, selectedSingles.size)
                }
                LargeButton(title, onClick = ::blockAll)
            }
            blocked.isEmpty() && selectedSingles.isNotEmpty() ->
                LargeButton(
                    if (selectedSingles.size == 1) L("Chặn số đã chọn") else L("Chặn %d số đã chọn", selectedSingles.size),
                    onClick = ::blockAll,
                )
            blocked.isEmpty() -> LargeButton(L("Về trang chính"), onClick = { Router.popToRoot() })
            else -> LargeButton(L("Xong"), onClick = ::blockAll)
        }
    }) {
        BackLink(L("Quay lại")) { Router.pop() }
        when {
            pending.isEmpty() && blocked.isEmpty() && covered.isNotEmpty() -> {
                ScreenTitle(L("Đã chặn sẵn"))
                Column(Modifier.csCard(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text(L("%d/%d số trong ảnh đã nằm trong danh sách chặn của bạn.", coveredCount, numbers.size), style = CSFont.Body, color = CSColor.Text)
                    CoveredRows(covered)
                    if (coveredCount < numbers.size) {
                        Text(L("Các số còn lại chưa gọi từ 2 lần hay cùng kiểu số."), style = CSFont.Secondary, color = CSColor.TextSecondary)
                    }
                }
            }
            pending.isEmpty() && blocked.isEmpty() -> {
                ScreenTitle(L("Không thấy số lặp lại"))
                Column(Modifier.csCard(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(L("Đọc được %d số, nhưng chưa số nào gọi từ 2 lần hay cùng kiểu số.", numbers.size), style = CSFont.Body, color = CSColor.Text)
                    if (singles.isEmpty()) {
                        Text(L("Bạn vẫn có thể chặn tay từng số ở Trang chính → Chặn số."), style = CSFont.Secondary, color = CSColor.TextSecondary)
                    }
                }
            }
            else -> {
                ScreenTitle(L("%d nhóm gọi lặp lại", pending.size + blocked.size))
                blocked.forEach { SuggestionCard(it, done = true, onBlock = {}, onSkip = {}) }
                pending.toList().forEach { s -> SuggestionCard(s, done = false, onBlock = { block(s) }, onSkip = { pending.remove(s) }) }
                if (covered.isNotEmpty()) {
                    Column(Modifier.csCard(padding = 18.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        Text(L("%d số khác trong ảnh đã được chặn sẵn.", coveredCount), style = CSFont.Secondary, color = CSColor.TextSecondary)
                        CoveredRows(covered)
                    }
                }
            }
        }
        if (singles.isNotEmpty()) {
            Column(Modifier.csCard(padding = 18.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(L("%d số chỉ gọi 1 lần. Muốn chặn số nào thì tích chọn.", singles.size), style = CSFont.Secondary, color = CSColor.TextSecondary)
                val allOn = selectedSingles.size == singles.size
                TextLink(if (allOn) L("Bỏ chọn tất cả") else L("Chọn tất cả"), style = CSFont.SecondarySemibold, onClick = {
                    selectedSingles.clear()
                    if (!allOn) selectedSingles.addAll(singles.map { it.typed })
                })
                singles.forEach { n ->
                    val on = n.typed in selectedSingles
                    CheckRow(on, onToggle = { if (on) selectedSingles.remove(n.typed) else selectedSingles.add(n.typed) }) {
                        PhoneText(country.format(n.typed), modifier = Modifier.weight(1f))
                    }
                }
            }
        }
        error?.let { ErrorBox(it) }
    }
}

@Composable
private fun SuggestionCard(s: Suggestion, done: Boolean, onBlock: () -> Unit, onSkip: () -> Unit) {
    val country = BlockStore.country
    val description = when (s.kind) {
        Suggestion.Kind.EXACT -> L("Cùng một số gọi %d lần", s.totalCalls)
        Suggestion.Kind.PREFIX -> L("%d số khác nhau cùng đầu %s", s.members.size, BlockPattern.create(s.raw, country.code).displayPrefix)
        Suggestion.Kind.SHAPE -> L("%d số khác nhau cùng kiểu, sẽ chặn %s số", s.members.size, fmt(BlockPattern.create(s.raw, country.code).expandedCount))
    }
    Column(Modifier.csCard(padding = 18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            PhoneText(country.format(s.raw), style = CSFont.Heading, modifier = Modifier.weight(1f))
            if (done) CSBadge(L("Đã chặn"), BadgeTone.Green)
            else CSBadge(L("Gọi %d lần", s.totalCalls), if (s.totalCalls >= 3) BadgeTone.Red else BadgeTone.Orange)
        }
        Text(description, style = CSFont.Secondary, color = CSColor.TextSecondary, maxLines = 2)
        if (!done) {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                MediumButton(L("Chặn"), onClick = onBlock, tone = Tone.Green, modifier = Modifier.weight(2f))
                MediumButton(L("Bỏ qua"), onClick = onSkip, tone = Tone.Gray, modifier = Modifier.weight(1f))
            }
        }
    }
}

@Composable
private fun CoveredRows(groups: List<CoveredGroup>) {
    val country = BlockStore.country
    groups.forEach { g ->
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                PhoneText(country.format(g.raw))
                Text(g.source, style = CSFont.Secondary, color = CSColor.TextSecondary, maxLines = 1)
            }
            CSBadge(if (g.count == 1) L("1 số") else L("%s số", fmt(g.count)), BadgeTone.Green)
        }
    }
}
