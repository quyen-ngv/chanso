package buzz.livyatan.chanso.reminders

import android.Manifest
import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import buzz.livyatan.chanso.MainActivity
import buzz.livyatan.chanso.R
import buzz.livyatan.chanso.data.Billing
import buzz.livyatan.chanso.data.TrialManager
import buzz.livyatan.chanso.i18n.L

/**
 * Nhắc 1 ngày trước và đúng lúc hết dùng thử, hẹn trên máy bằng AlarmManager.
 * Chỉ khi người dùng đã đồng ý nhận nhắc và chưa mua. Bấm vào thông báo là mở màn mua.
 *
 * Bản iOS còn có thông báo đẩy từ máy chủ (danh sách được duyệt, có danh sách mới);
 * bản Android chưa có vì cần Firebase Cloud Messaging và sửa máy chủ.
 */
object Reminders {
    private const val CHANNEL = "trial"
    private const val PREFS = "settings"
    private const val KEY_ON = "remindersOn"
    private const val KEY_INVITE = "inviteHandled"
    const val EXTRA_ROUTE = "route"
    private const val DAY = 86_400_000L

    fun isOn(context: Context) = prefs(context).getBoolean(KEY_ON, false)

    fun inviteHandled(context: Context) = prefs(context).getBoolean(KEY_INVITE, false)

    fun setInviteHandled(context: Context) = prefs(context).edit().putBoolean(KEY_INVITE, true).apply()

    fun hasPermission(context: Context): Boolean =
        Build.VERSION.SDK_INT < 33 ||
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED

    fun setOn(context: Context, on: Boolean) {
        prefs(context).edit().putBoolean(KEY_ON, on).putBoolean(KEY_INVITE, true).apply()
        schedule(context)
    }

    /** Hẹn lại (hoặc huỷ) cả hai lời nhắc theo trạng thái hiện tại. */
    fun schedule(context: Context) {
        val alarm = context.getSystemService(AlarmManager::class.java) ?: return
        val items = listOf(
            0 to TrialManager.endDate - DAY,
            1 to TrialManager.endDate,
        )
        for ((id, at) in items) {
            val pi = pending(context, id)
            alarm.cancel(pi)
            if (isOn(context) && !Billing.isPurchased.value && at > System.currentTimeMillis()) {
                alarm.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
            }
        }
    }

    private fun pending(context: Context, id: Int): PendingIntent =
        PendingIntent.getBroadcast(
            context, id,
            Intent(context, ReminderReceiver::class.java).putExtra("id", id),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

    fun show(context: Context, id: Int) {
        if (!isOn(context) || Billing.isPurchased.value || !hasPermission(context)) return
        val nm = context.getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(
            NotificationChannel(CHANNEL, L("Nhắc dùng thử"), NotificationManager.IMPORTANCE_DEFAULT)
        )
        val (title, body) = if (id == 0) {
            L("Còn 1 ngày dùng thử") to L("Mua Chanso để tiếp tục chặn số làm phiền sau khi hết dùng thử.")
        } else {
            L("Hết 3 ngày dùng thử") to L("Chặn số sẽ tạm ngưng. Mở Chanso để mua và chặn tiếp, danh sách của bạn vẫn được giữ.")
        }
        val open = PendingIntent.getActivity(
            context, 10 + id,
            Intent(context, MainActivity::class.java)
                .putExtra(EXTRA_ROUTE, "paywall")
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val n = NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_launcher_foreground)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setContentIntent(open)
            .setAutoCancel(true)
            .build()
        @Suppress("MissingPermission")
        NotificationManagerCompat.from(context).notify(100 + id, n)
    }

    private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
}

class ReminderReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        Reminders.show(context, intent.getIntExtra("id", 0))
    }
}

/** AlarmManager quên mọi hẹn khi máy khởi động lại. */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Intent.ACTION_BOOT_COMPLETED) return
        Reminders.schedule(context)
        ProtectionCheck.schedule(context)
        ProtectionCheck.check(context)
    }
}
