package buzz.livyatan.chanso.reminders

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.role.RoleManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import buzz.livyatan.chanso.MainActivity
import buzz.livyatan.chanso.R
import buzz.livyatan.chanso.i18n.L

/**
 * Tự kiểm tra quyền chặn cuộc gọi. Máy có thể âm thầm lấy lại quyền này (cập nhật hệ thống,
 * cài app chặn khác, đặt lại ứng dụng mặc định) mà không báo gì cho app, nên app tự xem lại
 * 2 lần mỗi ngày, lúc máy khởi động và sau khi app được cập nhật. Đã từng có quyền mà nay mất
 * thì báo một lần; bấm vào thông báo là mở app để bật lại.
 */
object ProtectionCheck {
    private const val CHANNEL = "protection"
    private const val PREFS = "settings"
    private const val KEY_WAS_HELD = "roleWasHeld"
    private const val KEY_ALERTED = "roleLossAlerted"
    private const val NOTIFICATION_ID = 200
    private const val REQUEST_CHECK = 20
    private const val REQUEST_OPEN = 21

    /** App gọi mỗi lần đọc trạng thái quyền: ghi nhớ đã từng có quyền, và gỡ cảnh báo cũ khi quyền đã trở lại. */
    fun record(context: Context, held: Boolean) {
        if (!held) return
        val prefs = prefs(context)
        if (prefs.getBoolean(KEY_WAS_HELD, false) && !prefs.getBoolean(KEY_ALERTED, false)) return
        prefs.edit().putBoolean(KEY_WAS_HELD, true).putBoolean(KEY_ALERTED, false).apply()
        NotificationManagerCompat.from(context).cancel(NOTIFICATION_ID)
    }

    /** Hẹn kiểm tra định kỳ. Hẹn không chính xác nên không tốn pin và không cần xin quyền gì. */
    fun schedule(context: Context) {
        val alarm = context.getSystemService(AlarmManager::class.java) ?: return
        val pi = PendingIntent.getBroadcast(
            context, REQUEST_CHECK, Intent(context, ProtectionReceiver::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        alarm.setInexactRepeating(
            AlarmManager.RTC, System.currentTimeMillis() + AlarmManager.INTERVAL_HALF_DAY, AlarmManager.INTERVAL_HALF_DAY, pi,
        )
    }

    /** Chạy ngầm: nếu đã từng có quyền mà nay mất, và chưa báo lần nào, thì hiện thông báo. */
    fun check(context: Context) {
        val held = context.getSystemService(RoleManager::class.java)?.isRoleHeld(RoleManager.ROLE_CALL_SCREENING) == true
        if (held) return record(context, true)
        val prefs = prefs(context)
        if (!shouldAlert(held, prefs.getBoolean(KEY_WAS_HELD, false), prefs.getBoolean(KEY_ALERTED, false))) return
        if (!Reminders.hasPermission(context)) return
        val nm = context.getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel(CHANNEL, L("Cảnh báo bảo vệ"), NotificationManager.IMPORTANCE_HIGH))
        val body = L("Máy đã tắt quyền chặn cuộc gọi của Chanso. Mở Chanso để bật lại.")
        val open = PendingIntent.getActivity(
            context, REQUEST_OPEN,
            Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val n = NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_launcher_foreground)
            .setContentTitle(L("Chanso đang không chặn cuộc gọi"))
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setContentIntent(open)
            .setAutoCancel(true)
            .build()
        @Suppress("MissingPermission")
        NotificationManagerCompat.from(context).notify(NOTIFICATION_ID, n)
        prefs.edit().putBoolean(KEY_ALERTED, true).apply()
    }

    /** Chỉ báo khi đã từng có quyền, nay mất, và chưa báo cho lần mất này. */
    fun shouldAlert(held: Boolean, wasHeld: Boolean, alerted: Boolean): Boolean = !held && wasHeld && !alerted

    private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
}

/** Nhận hẹn kiểm tra định kỳ, và lúc app vừa được cập nhật. */
class ProtectionReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        ProtectionCheck.schedule(context)
        ProtectionCheck.check(context)
    }
}
