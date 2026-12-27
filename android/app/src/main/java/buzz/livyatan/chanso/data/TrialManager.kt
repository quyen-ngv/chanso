package buzz.livyatan.chanso.data

import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.setValue
import kotlin.math.ceil

/**
 * Dùng thử 3 ngày, tính trong app từ lần mở đầu.
 *
 * Ngày bắt đầu lưu trong `trial.xml`, tệp này được Android sao lưu (Google Drive, chuyển máy)
 * nên xoá app cài lại thì Android trả lại ngày cũ. Cờ "đã cài" ở `install.xml` không được sao lưu:
 * thấy ngày cũ mà không thấy cờ là lần cài lại. Hết dùng thử quá 30 ngày mà cài lại thì được thử lại.
 * Máy tắt sao lưu thì cài lại sẽ được thử lại từ đầu (giới hạn của Android, không có Keychain như iOS).
 */
object TrialManager {
    const val TRIAL_DAYS = 3
    const val RENEW_AFTER_DAYS = 30
    private const val DAY = 86_400_000L

    var startDate by mutableLongStateOf(System.currentTimeMillis())
        private set

    fun init(context: Context) {
        val trial = context.getSharedPreferences("trial", Context.MODE_PRIVATE)
        val install = context.getSharedPreferences("install", Context.MODE_PRIVATE)
        val saved = trial.getLong("trialStart", 0L).takeIf { it > 0 }
        val now = System.currentTimeMillis()
        var start = saved ?: now
        val freshInstall = !install.getBoolean("installed", false)
        if (freshInstall && saved != null) {
            val end = start + TRIAL_DAYS * DAY
            if (now >= end + RENEW_AFTER_DAYS * DAY) start = now
        }
        install.edit().putBoolean("installed", true).apply()
        if (saved != start) trial.edit().putLong("trialStart", start).apply()
        startDate = start
    }

    val endDate: Long get() = startDate + TRIAL_DAYS * DAY

    val isActive: Boolean get() = System.currentTimeMillis() < endDate

    /** Số ngày còn lại, làm tròn lên, tối thiểu 0. */
    val daysLeft: Int get() {
        val ms = endDate - System.currentTimeMillis()
        if (ms <= 0) return 0
        return ceil(ms.toDouble() / DAY).toInt()
    }
}

/** Được chặn số không: đã mua, hoặc còn dùng thử. Hết hạn mà chưa mua thì dịch vụ chặn cho mọi cuộc gọi qua. */
object Access {
    fun isActive(): Boolean = Billing.isPurchased.value || TrialManager.isActive
}
