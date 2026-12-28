package buzz.livyatan.chanso.ui.theme

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** Màu theo DESIGN.md mục 1. Chỉ 3 màu mang nghĩa: xanh dương hành động, xanh lá đang tốt, đỏ cần làm ngay. */
object CSColor {
    val Blue = Color(0xFF0B63CE)
    val BluePressed = Color(0xFF094FA6)
    val BlueTint = Color(0xFFE8F0FC)
    val KeyX = Color(0xFFD6E4F7)
    val Green = Color(0xFF1B873F)
    val GreenTint = Color(0xFFE3F3E8)
    val Red = Color(0xFFC8102E)
    val RedTint = Color(0xFFFBE4E8)
    val OrangeText = Color(0xFF8A5300)
    val OrangeTint = Color(0xFFFFF0D6)
    val Text = Color(0xFF1C1C1E)
    val TextSecondary = Color(0xFF5C5C61)
    val Background = Color(0xFFF2F2F7)
    val Card = Color.White
    val Line = Color(0xFFE5E5EA)
    val SwitchOff = Color(0xFFC7C7CC)
    val Chevron = Color(0xFF8E8E93)
}

/** Chữ theo DESIGN.md mục 2: 7 cỡ, bản Android nhỏ hơn bảng gốc khoảng 15% (Roboto rộng hơn SF Pro). Số điện thoại dùng chữ số đều ("tnum"). */
object CSFont {
    fun size(points: Int, weight: FontWeight = FontWeight.Normal) =
        TextStyle(fontSize = points.sp, fontWeight = weight, lineHeight = (points * 1.25f).sp)

    val Display = size(40, FontWeight.ExtraBold)
    val Title = size(28, FontWeight.ExtraBold)
    val Heading = size(22, FontWeight.ExtraBold)
    val Subheading = size(19, FontWeight.Bold)
    val LargeButton = size(18, FontWeight.SemiBold)
    val Body = size(17)
    val BodyMedium = size(17, FontWeight.Medium)
    val BodySemibold = size(17, FontWeight.SemiBold)
    val Secondary = size(15)
    val SecondarySemibold = size(15, FontWeight.SemiBold)
    val Small = size(13, FontWeight.SemiBold)
    val SmallBold = size(13, FontWeight.Bold)
}

fun TextStyle.digits() = copy(fontFeatureSettings = "tnum")

object CSSpacing {
    val Screen = 20.dp
    val WideScreen = 28.dp
    val CardPadding = 20.dp
    val CardGap = 16.dp
    val InCardGap = 10.dp
}

object CSRadius {
    val Card = 20.dp
    val LargeButton = 16.dp
    val MediumButton = 14.dp
    val SmallButton = 12.dp
    val Badge = 12.dp
    val Input = 16.dp
}
