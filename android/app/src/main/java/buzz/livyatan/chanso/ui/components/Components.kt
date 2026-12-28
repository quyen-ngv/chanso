package buzz.livyatan.chanso.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.text.TextAutoSize
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowLeft
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.CameraAlt
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Group
import androidx.compose.material.icons.filled.Public
import androidx.compose.material.icons.filled.VerifiedUser
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import buzz.livyatan.chanso.i18n.L
import buzz.livyatan.chanso.i18n.fmt
import buzz.livyatan.chanso.data.CommunityStats
import buzz.livyatan.chanso.model.CommunityTag
import buzz.livyatan.chanso.ui.theme.CSColor
import buzz.livyatan.chanso.ui.theme.CSFont
import buzz.livyatan.chanso.ui.theme.CSRadius
import buzz.livyatan.chanso.ui.theme.CSSpacing
import buzz.livyatan.chanso.ui.theme.digits

// MARK: Nút (DESIGN.md mục 3): đúng 3 cỡ, chữ không bao giờ xuống 2 dòng

enum class Tone(val background: Color, val foreground: Color) {
    Blue(CSColor.Blue, Color.White),
    Red(CSColor.Red, Color.White),
    Green(CSColor.Green, Color.White),
    Gray(CSColor.Line, CSColor.Text),
    BlueTint(CSColor.BlueTint, CSColor.Blue),
    RedTint(CSColor.RedTint, CSColor.Red),
    Outline(CSColor.Card, CSColor.Blue),
    /** Chỉ có chữ, không nền: việc phụ trong một dòng (Gỡ, Bỏ chặn) để mỗi màn chỉ có một nút nổi. */
    RedText(Color.Transparent, CSColor.Red),
    BlueText(Color.Transparent, CSColor.Blue),
}

@Composable
private fun CsButton(
    text: String,
    onClick: () -> Unit,
    tone: Tone,
    height: Dp,
    radius: Dp,
    style: TextStyle,
    modifier: Modifier,
    enabled: Boolean,
    loading: Boolean,
    icon: ImageVector?,
    fill: Boolean,
) {
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    val shape = RoundedCornerShape(radius)
    // Nút chưa bấm được: nền xám, chữ xám, thay vì làm mờ cả nút (chữ trắng trên xanh nhạt rất khó đọc).
    val foreground = if (enabled) tone.foreground else CSColor.Chevron
    Row(
        modifier = modifier
            .then(if (fill) Modifier.fillMaxWidth() else Modifier)
            .height(height)
            .clip(shape)
            .background(if (enabled) tone.background.copy(alpha = tone.background.alpha * if (pressed) 0.85f else 1f) else CSColor.Line)
            .then(if (tone == Tone.Outline && enabled) Modifier.border(2.dp, CSColor.Blue, shape) else Modifier)
            .clickable(interactionSource = interaction, indication = null, enabled = enabled && !loading, role = Role.Button, onClick = onClick)
            .padding(horizontal = 16.dp),
        horizontalArrangement = Arrangement.Center,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (loading) {
            CircularProgressIndicator(color = foreground, strokeWidth = 3.dp, modifier = Modifier.size(26.dp))
        } else {
            if (icon != null) {
                Icon(icon, contentDescription = null, tint = foreground, modifier = Modifier.size(24.dp))
                Spacer(Modifier.width(10.dp))
            }
            // Chữ dài (bản dịch, cỡ chữ lớn) thì thu nhỏ dần đến 15 chứ không cắt bằng dấu ba chấm.
            BasicText(
                text, style = style.copy(color = foreground), maxLines = 1, overflow = TextOverflow.Ellipsis,
                autoSize = TextAutoSize.StepBased(minFontSize = 13.sp, maxFontSize = style.fontSize, stepSize = 1.sp),
            )
        }
    }
}

/** Nút lớn: cao 60, bo 16, chữ 22/600, rộng hết màn. */
@Composable
fun LargeButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    tone: Tone = Tone.Blue,
    enabled: Boolean = true,
    loading: Boolean = false,
    icon: ImageVector? = null,
) = CsButton(text, onClick, tone, 60.dp, CSRadius.LargeButton, CSFont.LargeButton, modifier, enabled, loading, icon, true)

/** Nút vừa: cao 52, bo 14, chữ 20/600, trong thẻ. */
@Composable
fun MediumButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    tone: Tone = Tone.Blue,
    enabled: Boolean = true,
    loading: Boolean = false,
    icon: ImageVector? = null,
    fill: Boolean = true,
) = CsButton(text, onClick, tone, 52.dp, CSRadius.MediumButton, CSFont.BodySemibold, modifier, enabled, loading, icon, fill)

/** Nút nhỏ: cao 44, bo 12, chữ 17/600, trong dòng danh sách. */
@Composable
fun SmallButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    tone: Tone = Tone.RedTint,
    icon: ImageVector? = null,
) = CsButton(text, onClick, tone, 44.dp, CSRadius.SmallButton, CSFont.SecondarySemibold, modifier, true, false, icon, false)

/** Liên kết chữ 20/600 xanh, vùng chạm 44. */
@Composable
fun TextLink(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    style: TextStyle = CSFont.BodySemibold,
    enabled: Boolean = true,
    loading: Boolean = false,
    maxLines: Int = 1,
) {
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    Row(
        modifier = modifier
            .heightIn(min = 44.dp)
            .alpha(if (enabled) 1f else 0.5f)
            .clickable(interactionSource = interaction, indication = null, enabled = enabled, role = Role.Button, onClick = onClick),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        if (loading) CircularProgressIndicator(color = CSColor.Blue, strokeWidth = 2.dp, modifier = Modifier.size(20.dp))
        Text(text, style = style, color = if (pressed) CSColor.BluePressed else CSColor.Blue, maxLines = maxLines, overflow = TextOverflow.Ellipsis)
    }
}

// MARK: Thẻ, nhãn, dòng

fun Modifier.csCard(padding: Dp = CSSpacing.CardPadding, border: Color? = null): Modifier {
    val shape = RoundedCornerShape(CSRadius.Card)
    return this
        .fillMaxWidth()
        .clip(shape)
        .background(CSColor.Card)
        .then(if (border != null) Modifier.border(BorderStroke(2.dp, border), shape) else Modifier)
        .padding(padding)
}

fun Modifier.csCard(padding: PaddingValues, border: Color? = null): Modifier {
    val shape = RoundedCornerShape(CSRadius.Card)
    return this
        .fillMaxWidth()
        .clip(shape)
        .background(CSColor.Card)
        .then(if (border != null) Modifier.border(BorderStroke(2.dp, border), shape) else Modifier)
        .padding(padding)
}

/** Ô xem trước / ô giải thích: nền xanh nhạt, bo 16, đệm 14×18. */
fun Modifier.csHint(background: Color = CSColor.BlueTint): Modifier = this
    .fillMaxWidth()
    .clip(RoundedCornerShape(16.dp))
    .background(background)
    .padding(horizontal = 18.dp, vertical = 14.dp)

@Composable
fun HintBox(title: String, detail: String?, modifier: Modifier = Modifier) {
    Column(modifier.csHint(), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(title, style = CSFont.BodySemibold, color = CSColor.Blue)
        if (!detail.isNullOrEmpty()) Text(detail, style = CSFont.Secondary, color = CSColor.TextSecondary)
    }
}

@Composable
fun ErrorBox(text: String, modifier: Modifier = Modifier) {
    Text(
        text, style = CSFont.SecondarySemibold, color = CSColor.Red,
        modifier = modifier.csHint(CSColor.RedTint),
    )
}

enum class BadgeTone { Red, Orange, Green }

@Composable
fun CSBadge(text: String, tone: BadgeTone) {
    val (fg, bg) = when (tone) {
        BadgeTone.Red -> CSColor.Red to CSColor.RedTint
        BadgeTone.Orange -> CSColor.OrangeText to CSColor.OrangeTint
        BadgeTone.Green -> CSColor.Green to CSColor.GreenTint
    }
    Text(
        text, style = CSFont.SmallBold, color = fg, maxLines = 1,
        modifier = Modifier.clip(RoundedCornerShape(CSRadius.Badge)).background(bg).padding(horizontal = 12.dp, vertical = 6.dp),
    )
}

/** Huy hiệu số bước: tròn 44 nền xanh nhạt, hoặc tròn 32 nền xám khi trong thẻ chật. */
@Composable
fun StepBadge(number: Int, compact: Boolean = false) {
    Box(
        Modifier.size(if (compact) 32.dp else 44.dp).clip(CircleShape)
            .background(if (compact) CSColor.Line else CSColor.BlueTint),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            "$number", style = if (compact) CSFont.SecondarySemibold.copy(fontWeight = FontWeight.Bold) else CSFont.Subheading,
            color = if (compact) CSColor.Text else CSColor.Blue,
        )
    }
}

/** Biểu tượng tròn 60 của thẻ trạng thái. */
@Composable
fun StatusIcon(icon: ImageVector, color: Color, tint: Color, size: Dp = 60.dp, iconSize: Dp = 32.dp) {
    Box(Modifier.size(size).clip(CircleShape).background(tint), contentAlignment = Alignment.Center) {
        Icon(icon, contentDescription = null, tint = color, modifier = Modifier.size(iconSize))
    }
}

@Composable
fun SectionHeader(text: String, modifier: Modifier = Modifier) {
    Text(text, style = CSFont.SecondarySemibold, color = CSColor.TextSecondary, modifier = modifier.padding(start = 4.dp))
}

@Composable
fun ChevronIcon(color: Color = CSColor.Chevron) {
    Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, contentDescription = null, tint = color, modifier = Modifier.size(28.dp))
}

@Composable
fun LineDivider() = HorizontalDivider(thickness = 1.dp, color = CSColor.Line)

/** Nút quay lại ghi tên màn trước (DESIGN.md mục 6, quy tắc 5). */
@Composable
fun BackLink(title: String, onClick: () -> Unit) {
    Row(
        Modifier.heightIn(min = 44.dp).clickable(role = Role.Button, onClickLabel = L("Quay lại %s", title), onClick = onClick),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(Icons.AutoMirrored.Filled.KeyboardArrowLeft, contentDescription = null, tint = CSColor.Blue, modifier = Modifier.size(30.dp))
        Text(title, style = CSFont.BodyMedium, color = CSColor.Blue, maxLines = 1)
    }
}

@Composable
fun ScreenTitle(text: String, modifier: Modifier = Modifier, color: Color = CSColor.Text, align: TextAlign? = null) {
    Text(text, style = CSFont.Title, color = color, textAlign = align, modifier = modifier)
}

/** Khung chuẩn của một màn: nền xám, lề 20, cuộn phần giữa, nút lớn đứng yên ở đáy. */
@Composable
fun ScreenScaffold(
    padding: Dp = CSSpacing.Screen,
    background: Color = CSColor.Background,
    footer: (@Composable ColumnScope.() -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    // Chừa thanh trạng thái ở khung ngoài, không phải trong phần cuộn: nội dung cuộn không chạy lên dưới giờ, pin.
    Column(Modifier.fillMaxSize().background(background).statusBarsPadding().imePadding()) {
        Column(
            Modifier.weight(1f).fillMaxWidth().verticalScroll(rememberScrollState())
                .then(if (footer == null) Modifier.navigationBarsPadding() else Modifier)
                .padding(horizontal = padding).padding(top = 8.dp, bottom = 16.dp),
            verticalArrangement = Arrangement.spacedBy(CSSpacing.CardGap),
            content = content,
        )
        if (footer != null) {
            Column(
                Modifier.fillMaxWidth().background(background).navigationBarsPadding()
                    .padding(horizontal = padding).padding(top = 12.dp, bottom = 12.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                content = footer,
            )
        }
    }
}

/** Dòng chữ có **đậm** kiểu Markdown, dùng cho các bước hướng dẫn. */
fun md(text: String): AnnotatedString = buildAnnotatedString {
    val parts = text.split("**")
    parts.forEachIndexed { i, part ->
        if (i % 2 == 1) withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append(part) } else append(part)
    }
}

/** Một bước có huy hiệu số và chữ. */
@Composable
fun StepRow(number: Int, text: String, compact: Boolean = false, modifier: Modifier = Modifier) {
    Row(modifier, horizontalArrangement = Arrangement.spacedBy(if (compact) 12.dp else 16.dp), verticalAlignment = Alignment.CenterVertically) {
        StepBadge(number, compact)
        Text(md(text), style = CSFont.Body, color = CSColor.Text, modifier = Modifier.weight(1f))
    }
}

/** Dòng chọn có vòng tròn tích, dùng ở Gợi ý và Chia sẻ. */
@Composable
fun CheckRow(
    checked: Boolean,
    onToggle: () -> Unit,
    modifier: Modifier = Modifier,
    content: @Composable RowScope.() -> Unit,
) {
    Row(
        // toggleable: trình đọc màn hình đọc được "đã chọn / chưa chọn".
        modifier.fillMaxWidth().heightIn(min = 52.dp).toggleable(value = checked, role = Role.Checkbox, onValueChange = { onToggle() }),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Box(
            Modifier.size(28.dp).clip(CircleShape)
                .then(if (checked) Modifier.background(CSColor.Blue) else Modifier.border(2.dp, CSColor.SwitchOff, CircleShape)),
            contentAlignment = Alignment.Center,
        ) {
            if (checked) Icon(Icons.Filled.Check, contentDescription = null, tint = Color.White, modifier = Modifier.size(20.dp))
        }
        content()
    }
}

/** Hộp thoại hỏi lại một lần cho việc nguy hiểm (bỏ chặn, gỡ). */
@Composable
fun ConfirmDialog(
    title: String,
    message: String,
    confirm: String,
    onConfirm: () -> Unit,
    onDismiss: () -> Unit,
    dismiss: String = L("Giữ nguyên"),
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(title, style = CSFont.Subheading, color = CSColor.Text) },
        text = { Text(message, style = CSFont.Secondary, color = CSColor.TextSecondary) },
        confirmButton = {
            TextButton(onClick = onConfirm) { Text(confirm, style = CSFont.BodySemibold, color = CSColor.Red) }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text(dismiss, style = CSFont.BodySemibold, color = CSColor.Blue) }
        },
        containerColor = CSColor.Card,
    )
}

@Composable
fun InfoDialog(title: String, message: String, button: String, onClose: () -> Unit) {
    AlertDialog(
        onDismissRequest = onClose,
        title = { Text(title, style = CSFont.Subheading, color = CSColor.Text) },
        text = { Text(message, style = CSFont.Secondary, color = CSColor.TextSecondary) },
        confirmButton = { TextButton(onClick = onClose) { Text(button, style = CSFont.BodySemibold, color = CSColor.Blue) } },
        containerColor = CSColor.Card,
    )
}

@Composable
fun LoadingCard(text: String) {
    Row(Modifier.csCard(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
        CircularProgressIndicator(color = CSColor.Blue, strokeWidth = 3.dp, modifier = Modifier.size(28.dp))
        Text(text, style = CSFont.Body, color = CSColor.TextSecondary)
    }
}

/** Công tắc: bật xanh lá, tắt xám `#C7C7CC` (DESIGN.md mục 3). */
@Composable
fun CSSwitch(checked: Boolean, onCheckedChange: ((Boolean) -> Unit)?) {
    Switch(
        checked = checked,
        onCheckedChange = onCheckedChange,
        colors = SwitchDefaults.colors(
            checkedTrackColor = CSColor.Green, checkedThumbColor = Color.White,
            uncheckedTrackColor = CSColor.SwitchOff, uncheckedThumbColor = Color.White,
            uncheckedBorderColor = CSColor.SwitchOff,
        ),
    )
}

/** Dòng có công tắc: nhãn 20 bên trái, dòng mô tả 17 bên dưới. Bấm cả dòng cũng đổi được. */
@Composable
fun ToggleRow(title: String, subtitle: String?, checked: Boolean, onCheckedChange: (Boolean) -> Unit, modifier: Modifier = Modifier) {
    Row(
        modifier.fillMaxWidth().heightIn(min = 72.dp)
            .toggleable(value = checked, role = Role.Switch, onValueChange = onCheckedChange)
            .padding(horizontal = 20.dp, vertical = 16.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(title, style = CSFont.BodySemibold, color = CSColor.Text)
            if (!subtitle.isNullOrEmpty()) Text(subtitle, style = CSFont.Secondary, color = CSColor.TextSecondary)
        }
        // Cả dòng là một công tắc; công tắc bên trong chỉ để nhìn, tránh trình đọc màn hình dừng hai lần.
        CSSwitch(checked, null)
    }
}

// MARK: Tag và huy hiệu xác minh

/** Chip chọn tag, cao 44. Đang chọn: nền xanh nhạt, viền và chữ xanh, dấu tích. */
@Composable
fun TagChip(title: String, isOn: Boolean, icon: ImageVector? = null, onClick: () -> Unit) {
    val shape = RoundedCornerShape(CSRadius.SmallButton)
    Row(
        Modifier.heightIn(min = 44.dp).clip(shape)
            .background(if (isOn) CSColor.BlueTint else CSColor.Card)
            .border(if (isOn) 2.dp else 1.dp, if (isOn) CSColor.Blue else CSColor.SwitchOff, shape)
            .toggleable(value = isOn, role = Role.Checkbox, onValueChange = { onClick() })
            .padding(horizontal = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        val shown = if (isOn) Icons.Filled.Check else icon
        if (shown != null) Icon(shown, contentDescription = null, tint = if (isOn) CSColor.Blue else CSColor.Text, modifier = Modifier.size(18.dp))
        Text(title, style = CSFont.SecondarySemibold, color = if (isOn) CSColor.Blue else CSColor.Text, maxLines = 1)
    }
}

/** Các tag của một danh sách: nhãn nhỏ, không bấm được, kèm huy hiệu xác minh. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun TagLabels(tags: List<CommunityTag>, background: Color = CSColor.Background, stats: CommunityStats? = null) {
    if (tags.isEmpty() && (stats == null || stats.isEmpty)) return
    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        tags.forEach { tag ->
            Text(
                tag.label, style = CSFont.Small, color = CSColor.TextSecondary, maxLines = 1,
                modifier = Modifier.clip(RoundedCornerShape(CSRadius.Badge)).background(background)
                    .padding(horizontal = 10.dp, vertical = 4.dp),
            )
        }
        if (stats != null) VerificationBadges(stats)
    }
}

/** Câu xác minh đầy đủ: "37 người báo · 12 máy xác thực · 5 quét từ ảnh · 2 nguồn web". */
fun verificationSentence(stats: CommunityStats): String = buildList {
    if (stats.reporters > 0) add(L("%s người báo", fmt(stats.reporters)))
    if (stats.verified > 0) add(L("%s máy xác thực", fmt(stats.verified)))
    if (stats.scans > 0) add(L("%s quét từ ảnh", fmt(stats.scans)))
    if (stats.sourceCount > 0) add(L("%s nguồn web", fmt(stats.sourceCount)))
}.joinToString(" · ")

/** Huy hiệu xác minh gọn: người báo, máy đã xác thực (xanh), quét từ ảnh, nguồn web. */
@Composable
fun VerificationBadges(stats: CommunityStats) {
    val items = listOf(
        Triple(Icons.Filled.Group, stats.reporters, false),
        Triple(Icons.Filled.VerifiedUser, stats.verified, true),
        Triple(Icons.Filled.CameraAlt, stats.scans, false),
        Triple(Icons.Filled.Public, stats.sourceCount, false),
    ).filter { it.second > 0 }
    items.forEach { (icon, value, highlight) ->
        val color = if (highlight) CSColor.Green else CSColor.TextSecondary
        Row(
            Modifier.padding(vertical = 4.dp, horizontal = 2.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            Icon(icon, contentDescription = null, tint = color, modifier = Modifier.size(15.dp))
            Text(fmt(value), style = CSFont.Small.digits(), color = color)
        }
    }
}

/** Số điện thoại hiển thị: chữ số đều, một dòng. */
@Composable
fun PhoneText(text: String, style: TextStyle = CSFont.Subheading, color: Color = CSColor.Text, modifier: Modifier = Modifier) {
    Text(text, style = style.digits(), color = color, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = modifier)
}
