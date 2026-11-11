// Thông báo đẩy cho app (APNs, src/apns.js):
//  - "approved":    danh sách bạn gửi đã được duyệt / gộp (gửi ngay khi quản trị viên xử lý bản gửi);
//  - "newLists":    có danh sách cộng đồng mới cùng nước;
//  - "listUpdates": danh sách bạn đang cài vừa có bản mới;
//  - "reminders":   nhắc mua quanh lúc hết dùng thử (REMINDER_OFFSETS), kèm một thông báo ẩn đúng lúc hết hạn
//                   để đánh thức app tạm ngưng chặn (BlockingGate trong app).
// Mỗi loại người dùng bật/tắt riêng trong app (prefs). Danh sách mới và bản mới được quét định kỳ (tick),
// nên sửa danh sách ở bất kỳ đâu (Telegram, Mini App, /admin) cũng được báo.
import { isDeadToken } from './apns.js';
import { MAX_NUMBERS_PER_LIST } from './patterns.js';

const DAY = 86_400_000;
/** Mốc nhắc mua so với lúc hết dùng thử: 1 ngày trước, đúng lúc, rồi sau 1, 3, 7 ngày. */
export const REMINDER_OFFSETS = [-1, 0, 1, 3, 7].map((d) => d * DAY);
/** Quá mốc hơn chừng này thì bỏ qua mốc đó (máy mới đăng ký khi đã quá hạn lâu không bị dồn nhiều tin). */
const REMINDER_WINDOW = DAY;

const TEXT = {
  vi: {
    approved: (name) => ['Danh sách đã được duyệt', `“${name}” của bạn đã hiện cho mọi người. Cảm ơn bạn đã chia sẻ.`],
    merged: (name) => ['Danh sách đã được duyệt', `Các số bạn gửi đã được thêm vào “${name}”. Cảm ơn bạn đã chia sẻ.`],
    newList: (name, n) => ['Danh sách cộng đồng mới', `“${name}” · ${n.toLocaleString('vi-VN')} số. Chạm để xem.`],
    updated: (name) => ['Danh sách có bản mới', `“${name}” vừa được cập nhật. Chạm để tải bản mới.`],
    reminder: [
      ['Còn 1 ngày dùng thử', 'Mua Chanso để tiếp tục chặn số làm phiền sau khi hết dùng thử.'],
      ['Hết 3 ngày dùng thử', 'Chặn số sẽ tạm ngưng. Mở Chanso để mua và chặn tiếp, danh sách của bạn vẫn được giữ.'],
      ['Chặn số đang tạm ngưng', 'Danh sách của bạn vẫn còn. Mua một lần để bật lại.'],
      ['Chặn số đang tạm ngưng', 'Số làm phiền lại gọi được cho bạn. Mua một lần để chặn tiếp.'],
      ['Danh sách chặn của bạn vẫn còn', 'Mua Chanso để bật lại chặn số bất cứ lúc nào.'],
    ],
  },
  en: {
    approved: (name) => ['Your list was approved', `“${name}” is now public. Thanks for sharing.`],
    merged: (name) => ['Your list was approved', `The numbers you sent were added to “${name}”. Thanks for sharing.`],
    newList: (name, n) => ['New community list', `“${name}” · ${n.toLocaleString('en-US')} numbers. Tap to view.`],
    updated: (name) => ['List updated', `“${name}” has a new version. Tap to download it.`],
    reminder: [
      ['1 day of trial left', 'Buy Chanso to keep blocking unwanted numbers after the trial.'],
      ['Your 3-day trial has ended', 'Blocking will pause. Open Chanso to buy and keep blocking. Your lists are kept.'],
      ['Blocking is paused', 'Your lists are still here. Buy once to turn blocking back on.'],
      ['Blocking is paused', 'Unwanted numbers can reach you again. Buy once to keep blocking.'],
      ['Your block lists are still here', 'Buy Chanso to turn blocking back on any time.'],
    ],
  },
};
const text = (lang) => TEXT[lang] ?? TEXT.vi;

const alert = ([title, body], route) => ({ aps: { alert: { title, body }, sound: 'default' }, route });

/**
 * createPush(store, { send(token, env, opts) → { ok, status, reason }, log, now })
 * Trả { events: { submissionResolved }, tick(), start(ms), stop(), idle() }.
 */
export function createPush(store, { send, log = console, now = () => Date.now() }) {
  const running = new Set();
  const bg = (fn) => {
    const p = Promise.resolve()
      .then(fn)
      .catch((e) => log.warn(`Push: ${e.message}`))
      .finally(() => running.delete(p));
    running.add(p);
    return p;
  };

  async function deliver(device, payload, opts = {}) {
    const r = await send(device.token, device.environment, { payload, ...opts });
    if (!r.ok) {
      if (isDeadToken(r)) store.deleteDevice(device.token);
      else log.warn(`Push: ${r.status} ${r.reason}`);
    }
    return r.ok;
  }

  async function deliverAll(devices, make) {
    let sent = 0;
    for (let i = 0; i < devices.length; i += 10) {
      const batch = devices.slice(i, i + 10);
      const ok = await Promise.all(batch.map((d) => deliver(d, make(d))));
      sent += ok.filter(Boolean).length;
    }
    return sent;
  }

  /** Danh sách vừa duyệt cho người gửi: không báo thêm "danh sách mới" cho chính họ. */
  const skipNewListFor = new Map();

  const events = {
    submissionResolved(sub, out) {
      if (out.kind !== 'approved' && out.kind !== 'merged') return;
      const token = sub.pushToken;
      if (out.kind === 'approved' && token) skipNewListFor.set(out.list.id, token);
      if (!token) return;
      bg(async () => {
        const device = store.getDevice(token);
        if (!device || device.prefs.approved === false) return;
        const t = text(device.language);
        const msg = out.kind === 'approved' ? t.approved(out.list.name) : t.merged(out.list.name);
        await deliver(device, alert(msg, { type: 'list', id: out.list.id }));
      });
    },
  };

  /** Quét danh sách mới / có bản mới, và các mốc nhắc mua. Trả số thông báo đã gửi. */
  async function tick() {
    let sent = 0;
    // Lần đầu bật thông báo: coi mọi danh sách đang có là đã báo, không gửi dồn.
    store.runOnce('push-init', () => {
      for (const l of store.allLists()) store.setPushSeen(l.id, l.version);
    });
    const devices = store.devices();
    const seen = store.pushSeen();
    for (const l of store.allLists()) {
      const was = seen.get(l.id);
      if (was !== undefined && was >= l.version) continue;
      store.setPushSeen(l.id, l.version);
      if (l.hidden || l.numberCount > MAX_NUMBERS_PER_LIST) continue;
      const route = { type: 'list', id: l.id };
      if (was === undefined) {
        const skip = skipNewListFor.get(l.id);
        skipNewListFor.delete(l.id);
        const targets = devices.filter(
          (d) => d.countryCode === l.countryCode && d.prefs.newLists !== false && d.token !== skip,
        );
        sent += await deliverAll(targets, (d) => alert(text(d.language).newList(l.name, l.numberCount), route));
      } else {
        const targets = devices.filter((d) => d.installed.includes(l.id) && d.prefs.listUpdates !== false);
        sent += await deliverAll(targets, (d) => alert(text(d.language).updated(l.name), route));
      }
    }

    const t0 = now();
    for (const d of devices) {
      if (d.purchased || !d.trialEnd) continue;
      const end = Date.parse(d.trialEnd);
      if (!Number.isFinite(end)) continue;
      let i = d.remindersSent;
      while (i < REMINDER_OFFSETS.length && end + REMINDER_OFFSETS[i] <= t0) {
        const late = t0 - (end + REMINDER_OFFSETS[i]) > REMINDER_WINDOW;
        if (REMINDER_OFFSETS[i] === 0 && !late) {
          // Thông báo ẩn: đánh thức app để tạm ngưng chặn, không cần quyền hiện thông báo.
          await deliver(d, { aps: { 'content-available': 1 }, route: { type: 'access' } }, { pushType: 'background' });
        }
        if (!late && d.prefs.reminders === true) {
          if (await deliver(d, alert(text(d.language).reminder[i], { type: 'paywall' }), { collapseId: 'trial' })) sent++;
        }
        i++;
      }
      if (i !== d.remindersSent) store.setRemindersSent(d.token, i);
    }
    return sent;
  }

  let timer = null;
  return {
    events,
    tick,
    start(ms = 10 * 60_000) {
      const run = () => bg(tick);
      run();
      timer = setInterval(run, ms);
      timer.unref?.();
    },
    stop: () => clearInterval(timer),
    idle: () => Promise.all([...running]),
  };
}

/** Gộp nhiều bộ sự kiện (Telegram, push) thành một. */
export function mergeEvents(...list) {
  const all = list.filter(Boolean);
  const names = new Set(all.flatMap((e) => Object.keys(e)));
  const out = {};
  for (const n of names) out[n] = (...args) => all.forEach((e) => e[n]?.(...args));
  return out;
}
