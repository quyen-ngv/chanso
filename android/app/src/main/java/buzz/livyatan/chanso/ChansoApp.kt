package buzz.livyatan.chanso

import android.app.Application
import buzz.livyatan.chanso.data.Billing
import buzz.livyatan.chanso.data.BlockLog
import buzz.livyatan.chanso.data.BlockStore
import buzz.livyatan.chanso.data.TrialManager
import buzz.livyatan.chanso.i18n.Lang
import buzz.livyatan.chanso.reminders.ProtectionCheck
import buzz.livyatan.chanso.screening.CallBlocking
import buzz.livyatan.chanso.ui.AppState
import buzz.livyatan.chanso.ui.PinLock

/** Khởi tạo một lần cho cả app, dịch vụ chặn cuộc gọi và các bộ nhận lời nhắc (cùng tiến trình). */
class ChansoApp : Application() {
    override fun onCreate() {
        super.onCreate()
        Lang.init(this)
        BlockStore.init(this)
        BlockLog.init(this)
        TrialManager.init(this)
        Billing.init(this)
        AppState.init(this)
        PinLock.init(this)
        CallBlocking.refresh(this)
        ProtectionCheck.schedule(this)
    }
}
