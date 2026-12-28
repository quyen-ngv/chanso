package buzz.livyatan.chanso.screening

import android.app.role.RoleManager
import android.content.Context
import android.content.Intent
import android.provider.Settings
import android.telecom.Call
import android.telecom.CallScreeningService
import android.telecom.TelecomManager
import android.util.Log
import buzz.livyatan.chanso.data.Access
import buzz.livyatan.chanso.data.BlockLog
import buzz.livyatan.chanso.data.BlockReason
import buzz.livyatan.chanso.data.BlockStore
import buzz.livyatan.chanso.data.BlockedCall
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * Android gọi dịch vụ này cho mỗi cuộc gọi đến (từ số không có trong danh bạ) khi Chanso giữ vai trò
 * "ứng dụng chặn cuộc gọi và số spam". Số khớp danh sách chặn thì bị từ chối, không đổ chuông,
 * vẫn ghi trong nhật ký cuộc gọi để người dùng biết.
 *
 * Bản iOS phải nạp từng số vào iPhone trước (Call Directory); ở đây so thẳng với dãy số lúc có cuộc gọi,
 * nên thêm hay bỏ chặn có hiệu lực ngay, không có bước "đưa số vào máy".
 */
class ChansoScreeningService : CallScreeningService() {
    override fun onScreenCall(details: Call.Details) {
        val allow = CallResponse.Builder().build()
        if (details.callDirection != Call.Details.DIRECTION_INCOMING) {
            respondToCall(details, allow)
            return
        }
        val number = details.handle?.schemeSpecificPart
        val hidden = details.handlePresentation != TelecomManager.PRESENTATION_ALLOWED
        val reason = if (Access.isActive()) BlockStore.check(number, hidden) else null
        if (reason == null) {
            respondToCall(details, allow)
            return
        }
        if (reason == BlockReason.Unknown) {
            // Số lạ: cho cuộc gọi vào nhưng không đổ chuông. Điện thoại vẫn ghi cuộc gọi nhỡ và báo như thường.
            // Ghi lại để người dùng xem được, và để lần gọi lại ngay sau đó được đổ chuông.
            Log.i("Chanso", "Tắt chuông số lạ")
            BlockLog.add(BlockedCall(number.orEmpty(), reason.code, BlockStore.country.code, System.currentTimeMillis()))
            respondToCall(details, CallResponse.Builder().setSilenceCall(true).build())
            return
        }
        Log.i("Chanso", "Chặn cuộc gọi: ${reason.code}")
        BlockLog.add(BlockedCall(number.orEmpty(), reason.code, BlockStore.country.code, System.currentTimeMillis()))
        respondToCall(
            details,
            CallResponse.Builder()
                .setDisallowCall(true)
                .setRejectCall(true)
                .setSkipCallLog(false)
                .setSkipNotification(true)
                .build()
        )
    }
}

/** Trạng thái bật chặn cuộc gọi: Chanso có giữ vai trò ROLE_CALL_SCREENING không. */
object CallBlocking {
    private val _enabled = MutableStateFlow(false)
    val enabled: StateFlow<Boolean> = _enabled.asStateFlow()

    fun refresh(context: Context) {
        val rm = context.getSystemService(RoleManager::class.java)
        _enabled.value = rm?.isRoleHeld(RoleManager.ROLE_CALL_SCREENING) == true
        buzz.livyatan.chanso.reminders.ProtectionCheck.record(context, _enabled.value)
    }

    /** Hộp thoại hệ thống "Đặt Chanso làm ứng dụng chặn cuộc gọi?". null nếu máy không có vai trò này. */
    fun requestIntent(context: Context): Intent? {
        val rm = context.getSystemService(RoleManager::class.java) ?: return null
        if (!rm.isRoleAvailable(RoleManager.ROLE_CALL_SCREENING)) return null
        return rm.createRequestRoleIntent(RoleManager.ROLE_CALL_SCREENING)
    }

    /** Dự phòng khi hộp thoại không hiện (người dùng đã từ chối 2 lần): mở Cài đặt → Ứng dụng mặc định. */
    fun settingsIntent(): Intent =
        Intent(Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
}
