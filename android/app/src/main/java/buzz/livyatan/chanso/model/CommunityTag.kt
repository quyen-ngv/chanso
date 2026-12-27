package buzz.livyatan.chanso.model

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.AccountBalance
import androidx.compose.material.icons.outlined.Campaign
import androidx.compose.material.icons.outlined.CreditCard
import androidx.compose.material.icons.outlined.HealthAndSafety
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.MoreHoriz
import androidx.compose.material.icons.outlined.Payments
import androidx.compose.material.icons.outlined.Warning
import androidx.compose.ui.graphics.vector.ImageVector
import buzz.livyatan.chanso.i18n.L

/** Nhóm của một danh sách cộng đồng. Mã tiếng Anh dùng chung với máy chủ; chữ hiển thị do app dịch. */
enum class CommunityTag(val raw: String) {
    TELESALE("telesale"),
    LOAN("loan"),
    INSURANCE("insurance"),
    REAL_ESTATE("real_estate"),
    DEBT("debt"),
    SCAM("scam"),
    BANK("bank"),
    OTHER("other");

    val label: String
        get() = when (this) {
            TELESALE -> L("Telesale")
            LOAN -> L("Vay / Tín dụng")
            INSURANCE -> L("Bảo hiểm")
            REAL_ESTATE -> L("Bất động sản")
            DEBT -> L("Đòi nợ")
            SCAM -> L("Lừa đảo")
            BANK -> L("Ngân hàng")
            OTHER -> L("Khác")
        }

    val icon: ImageVector
        get() = when (this) {
            TELESALE -> Icons.Outlined.Campaign
            LOAN -> Icons.Outlined.CreditCard
            INSURANCE -> Icons.Outlined.HealthAndSafety
            REAL_ESTATE -> Icons.Outlined.Home
            DEBT -> Icons.Outlined.Payments
            SCAM -> Icons.Outlined.Warning
            BANK -> Icons.Outlined.AccountBalance
            OTHER -> Icons.Outlined.MoreHoriz
        }

    companion object {
        /** Đổi mảng mã từ máy chủ sang tag, bỏ mã lạ và mã lặp, giữ thứ tự cố định của bộ tag. */
        fun parse(raws: List<String>): List<CommunityTag> {
            val set = raws.toSet()
            return entries.filter { it.raw in set }
        }
    }
}
