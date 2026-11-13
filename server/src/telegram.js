// Bot Telegram cho người quản trị: báo bản gửi mới kèm nút Duyệt / Từ chối / Để sau, báo lượt tải danh sách, báo mua/hoàn tiền,
// và Mini App quản trị ở /tg (đăng nhập bằng chữ ký initData của Telegram, chỉ ID trong TELEGRAM_ADMIN_IDS).
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { numberCount, describeCounts, MAX_NUMBERS_PER_LIST } from './patterns.js';
import { resolveSubmission, editList, previewMerge, previewAdd, addToList } from './moderation.js';
import { listStats, repeatStats } from './repeats.js';
import { analyzePatterns, overview } from './analysis.js';
import { tagLabel } from './tags.js';
import { mergeEvents, reminderReport } from './push.js';
import { miniAppPage } from './miniapp.js';

const fmt = (n) => n.toLocaleString('vi-VN');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const SHOW_PATTERNS = 25;
const MAX_RESEND = 10;

/** Gọi Bot API. Lỗi không kèm token (chỉ tên hàm và mô tả của Telegram). */
export function telegramApi(token, fetchImpl = globalThis.fetch) {
  return async (method, params = {}) => {
    const res = await fetchImpl(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(params),
      signal: AbortSignal.timeout(15000),
    });
    const d = await res.json().catch(() => ({}));
    if (!d.ok) throw new Error(`${method}: ${d.description ?? 'HTTP ' + res.status}`);
    return d.result;
  };
}

/**
 * Kiểm chữ ký initData của Mini App (https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app).
 * Trả về user ({ id, first_name, … }) nếu đúng và chưa quá hạn, ngược lại null.
 */
export function verifyInitData(initData, token, { maxAgeSec = 24 * 3600, now = Date.now() } = {}) {
  if (typeof initData !== 'string' || !initData || initData.length > 8192) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get('hash') ?? '';
  if (!/^[0-9a-f]{64}$/.test(hash)) return null;
  params.delete('hash');
  const dcs = [...params.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');
  const secret = createHmac('sha256', 'WebAppData').update(token).digest();
  const calc = createHmac('sha256', secret).update(dcs).digest();
  if (!timingSafeEqual(calc, Buffer.from(hash, 'hex'))) return null;
  const authDate = Number(params.get('auth_date'));
  if (!authDate || now / 1000 - authDate > maxAgeSec) return null;
  try {
    const user = JSON.parse(params.get('user') ?? '');
    return Number.isSafeInteger(user?.id) ? user : null;
  } catch {
    return null;
  }
}

export function parseAdminIds(text) {
  return String(text ?? '')
    .split(/[\s,;]+/)
    .filter((s) => /^\d{1,20}$/.test(s))
    .map(Number);
}

function sameString(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
}

const SHOW_REPEATS = 10;

/** Đoạn "Đã có người khác gửi" cho tin bản gửi mới (repeats từ repeatStats). */
function repeatsText(repeats) {
  if (!repeats.length) return '';
  const rows = repeats.slice(0, SHOW_REPEATS).map((r) => {
    const where = r.inLists.length
      ? ' · có trong ' + r.inLists.map((l) => `#${l.id} “${esc(l.name)}”`).join(', ')
      : '';
    return `<code>${esc(r.pattern)}</code> · ${r.people} người${where}`;
  });
  const more = repeats.length > SHOW_REPEATS ? `\n… và ${repeats.length - SHOW_REPEATS} dòng nữa` : '';
  return `\n\n🔁 <b>Đã có người khác gửi</b> (tính cả lần này)\n${rows.join('\n')}${more}`;
}

const scanCount = (sub) => Object.values(sub.origins ?? {}).filter((o) => o === 'scan').length;

function submissionText(sub, repeats = []) {
  const n = numberCount(sub.patterns);
  const shown = sub.patterns
    .slice(0, SHOW_PATTERNS)
    .map((p) => `<code>${esc(p)}</code>`)
    .join('\n');
  const more = sub.patterns.length > SHOW_PATTERNS ? `\n… và ${sub.patterns.length - SHOW_PATTERNS} dòng nữa` : '';
  const over =
    n > MAX_NUMBERS_PER_LIST
      ? `\n⚠️ Vượt giới hạn ${fmt(MAX_NUMBERS_PER_LIST)} số: mở “Sửa hoặc gộp” để bớt dãy trước khi duyệt.`
      : '';
  return (
    `📝 <b>Danh sách mới chờ duyệt</b>\n` +
    `#${sub.id} · <b>${esc(sub.name)}</b> · ${sub.countryCode}\n` +
    (sub.tags?.length ? `🏷 ${sub.tags.map((t) => esc(tagLabel(t))).join(', ')}\n` : '') +
    `${describeCounts(sub.patterns)} · gửi ngày ${sub.createdOn}${over}\n` +
    `${sub.verified ? '✅ Máy đã xác thực (App Attest)' : '▫️ Chưa xác thực máy'}${
      scanCount(sub) ? ` · ${scanCount(sub)} dãy từ ảnh chụp` : ''
    }\n\n${shown}${more}` +
    repeatsText(repeats)
  );
}

const money = (price, currency) => {
  if (price == null || !currency) return '';
  try {
    return new Intl.NumberFormat('vi-VN', { style: 'currency', currency }).format(price);
  } catch {
    return `${price} ${esc(currency)}`;
  }
};

/** Tin báo từ App Store Server Notifications (xem appstore.js). */
export function appStoreText(e) {
  const head = {
    ONE_TIME_CHARGE: '💰 <b>Có người mua Chanso</b>',
    REFUND: '↩️ <b>Có người được hoàn tiền</b>',
    REFUND_REVERSED: '🔁 <b>Apple huỷ hoàn tiền</b> (người dùng giữ bản mua)',
    TEST: '🧪 <b>Apple gửi thông báo thử</b>',
  }[e.type] ?? `ℹ️ <b>${esc(e.type)}</b>`;
  const parts = [money(e.price, e.currency), e.storefront && esc(e.storefront), e.environment === 'Sandbox' && 'Sandbox (thử)'];
  const line = parts.filter(Boolean).join(' · ');
  return line ? `${head}\n${line}` : head;
}

function statusLine(out) {
  const by = out.by ? ` · ${esc(out.by)}` : '';
  if (out.kind === 'approved') return `✅ <b>Đã duyệt</b> thành danh sách #${out.list.id} “${esc(out.list.name)}”${by}`;
  if (out.kind === 'merged') {
    const dropped = out.dropped ? `, bỏ ${out.dropped} dòng trùng` : '';
    return `🔀 <b>Đã gộp</b> vào #${out.list.id} “${esc(out.list.name)}”: thêm ${out.added} dãy${dropped}, phiên bản ${out.list.version}${by}`;
  }
  if (out.kind === 'rejected') return `❌ <b>Đã từ chối</b>${by}`;
  return `⏳ <b>Để sau</b> · vẫn trong hàng chờ${by}`;
}

/**
 * opts: { token, adminIds, publicUrl, call?, log?, downloadDelayMs? }
 * Trả về { events, webhook (Hono, gắn ở /telegram), miniApp (Hono, gắn ở /tg), page (trang /tg), setup(), flushDownloads(), idle() }.
 */
export function createTelegram(store, { token, adminIds = [], publicUrl, call, log = console, downloadDelayMs = 30_000, extraEvents }) {
  if (!token) throw new Error('Thiếu TELEGRAM_BOT_TOKEN.');
  call ??= telegramApi(token);
  const admins = new Set(adminIds.map(Number));
  const isAdmin = (id) => admins.has(Number(id));
  const webhookSecret = createHash('sha256').update('chanso-webhook|' + token).digest('hex');
  const base = String(publicUrl ?? '').replace(/\/+$/, '');
  const appUrl = (query = '') => `${base}/tg${query}`;

  // Việc gửi Telegram chạy nền; idle() đợi hết (dùng trong kiểm thử).
  const running = new Set();
  const bg = (fn) => {
    const p = Promise.resolve()
      .then(fn)
      .catch((e) => log.warn(`Telegram: ${e.message}`))
      .finally(() => running.delete(p));
    running.add(p);
    return p;
  };
  const tryCall = (method, params) => call(method, params).catch((e) => log.warn(`Telegram: ${e.message}`));

  const repeatsOf = (sub) => repeatStats(store, { countryCode: sub.countryCode, patterns: sub.patterns });
  const repeatButton = (sub) => [{ text: '➕ Thêm số trùng vào danh sách', web_app: { url: appUrl(`?tab=repeats&sub=${sub.id}`) } }];

  const pendingKeyboard = (sub, later = false, repeats = repeatsOf(sub)) => ({
    inline_keyboard: [
      [
        { text: '✅ Duyệt', callback_data: `ok:${sub.id}` },
        { text: '❌ Từ chối', callback_data: `no:${sub.id}` },
        ...(later ? [] : [{ text: '⏳ Để sau', callback_data: `later:${sub.id}` }]),
      ],
      [{ text: '✏️ Sửa hoặc gộp', web_app: { url: appUrl(`?sub=${sub.id}`) } }],
      ...(repeats.some((r) => !r.inLists.length) ? [repeatButton(sub)] : []),
    ],
  });

  const resolvedKeyboard = (out) =>
    out.list ? { inline_keyboard: [[{ text: 'Xem danh sách', web_app: { url: appUrl(`?list=${out.list.id}`) } }]] } : { inline_keyboard: [] };

  async function sendSubmission(sub, chatIds = admins) {
    const repeats = repeatsOf(sub);
    for (const chatId of chatIds) {
      const m = await tryCall('sendMessage', {
        chat_id: chatId,
        text: submissionText(sub, repeats),
        parse_mode: 'HTML',
        reply_markup: pendingKeyboard(sub, false, repeats),
      });
      if (m?.message_id) store.addTgMessage(sub.id, chatId, m.message_id);
    }
  }

  async function editAll(sub, out, keyboard) {
    const repeats = repeatsOf(sub);
    for (const { chatId, messageId } of store.tgMessages(sub.id)) {
      await tryCall('editMessageText', {
        chat_id: chatId,
        message_id: messageId,
        text: submissionText(sub, repeats) + '\n\n' + statusLine(out),
        parse_mode: 'HTML',
        reply_markup: keyboard,
      });
    }
  }

  // ---- Lượt tải: gom trong downloadDelayMs rồi gửi một tin ----
  const downloads = new Map();
  let timer = null;
  async function flushDownloads() {
    clearTimeout(timer);
    timer = null;
    if (!downloads.size) return;
    const lines = [...downloads.entries()].map(
      ([id, d]) => `• <b>${esc(d.name)}</b> (#${id}): +${d.count} lượt · tổng ${fmt(d.total)}`,
    );
    downloads.clear();
    for (const chatId of admins) {
      await tryCall('sendMessage', { chat_id: chatId, text: `📥 <b>Có người tải danh sách</b>\n${lines.join('\n')}`, parse_mode: 'HTML' });
    }
  }

  // extraEvents (vd. thông báo đẩy) chạy cùng mỗi khi bản gửi được xử lý, kể cả từ nút Telegram và Mini App.
  const events = mergeEvents(extraEvents, {
    submissionAdded: (sub) => bg(() => sendSubmission(sub)),
    submissionResolved: (sub, out) =>
      bg(async () => {
        await editAll(sub, out, resolvedKeyboard(out));
        store.deleteTgMessages(sub.id);
      }),
    submissionLater: (sub, by) => bg(() => editAll(sub, { kind: 'later', by }, pendingKeyboard(sub, true))),
    appStore: (e) =>
      bg(async () => {
        for (const chatId of admins) await tryCall('sendMessage', { chat_id: chatId, text: appStoreText(e), parse_mode: 'HTML' });
      }),
    listDownloaded: (list) => {
      const d = downloads.get(list.id) ?? { count: 0 };
      downloads.set(list.id, { name: list.name, count: d.count + 1, total: list.userCount });
      if (!timer) {
        timer = setTimeout(() => bg(flushDownloads), downloadDelayMs);
        timer.unref?.();
      }
    },
  });

  // ---- Webhook ----
  async function onCallback(q) {
    const answer = (text, alert = false) =>
      tryCall('answerCallbackQuery', { callback_query_id: q.id, text, show_alert: alert });
    if (!isAdmin(q.from?.id)) return answer('Tài khoản này không có quyền quản trị.', true);
    const m = /^(ok|no|later):(\d+)$/.exec(q.data ?? '');
    if (!m) return answer('Nút không rõ.');
    const id = Number(m[2]);
    const sub = store.getSubmission(id);
    const by = q.from.first_name || q.from.username || String(q.from.id);
    if (!sub) {
      if (q.message) {
        await tryCall('editMessageReplyMarkup', {
          chat_id: q.message.chat.id,
          message_id: q.message.message_id,
          reply_markup: { inline_keyboard: [] },
        });
      }
      return answer('Bản gửi này đã được xử lý trước đó.');
    }
    if (m[1] === 'later') {
      await answer('Để lại trong hàng chờ.');
      return events.submissionLater(sub, by);
    }
    const r = resolveSubmission(store, id, { action: m[1] === 'ok' ? 'approve' : 'reject' }, { events, by });
    if (!r.ok) return answer(r.error.slice(0, 190), true);
    return answer(r.kind === 'approved' ? 'Đã duyệt.' : 'Đã từ chối.');
  }

  async function onMessage(msg) {
    if (msg.chat?.type !== 'private' || typeof msg.text !== 'string') return;
    const cmd = msg.text.trim().split(/\s|@/)[0];
    const chatId = msg.chat.id;
    const reply = (text, extra = {}) => tryCall('sendMessage', { chat_id: chatId, text, parse_mode: 'HTML', ...extra });
    if (!isAdmin(msg.from?.id)) {
      if (admins.size === 0) log.info(`Telegram: tin nhắn từ ID ${msg.from?.id} (chưa đặt TELEGRAM_ADMIN_IDS).`);
      return reply(`ID Telegram của bạn: <code>${msg.from?.id}</code>\nBot này chỉ dành cho người quản trị Chanso.`);
    }
    const pending = store.pendingSubmissions();
    if (cmd === '/thongke') return reply(reminderReport(store.reminderStats()));
    if (cmd === '/cho') {
      if (!pending.length) return reply('Hàng chờ trống.');
      for (const sub of pending.slice(0, MAX_RESEND)) await sendSubmission(sub, [chatId]);
      if (pending.length > MAX_RESEND) {
        return reply(`Còn ${pending.length - MAX_RESEND} bản gửi nữa, mở trang quản trị để xem hết.`, {
          reply_markup: { inline_keyboard: [[{ text: 'Mở trang quản trị', web_app: { url: appUrl() } }]] },
        });
      }
      return;
    }
    return reply(
      `Chào ${esc(msg.from.first_name ?? '')}. Hàng chờ đang có <b>${pending.length}</b> bản gửi.\n` +
        'Bản gửi mới và lượt tải danh sách sẽ báo ở đây. Gõ /cho để xem lại hàng chờ, /thongke để xem dùng thử và nhắc mua.',
      { reply_markup: { inline_keyboard: [[{ text: 'Mở trang quản trị', web_app: { url: appUrl() } }]] } },
    );
  }

  const webhook = new Hono();
  webhook.post('/webhook', async (c) => {
    if (!sameString(c.req.header('x-telegram-bot-api-secret-token') ?? '', webhookSecret)) {
      return c.text('forbidden', 403);
    }
    let update;
    try {
      update = await c.req.json();
    } catch {
      return c.text('ok');
    }
    try {
      if (update.callback_query) await onCallback(update.callback_query);
      else if (update.message) await onMessage(update.message);
    } catch (e) {
      log.warn(`Telegram webhook: ${e.message}`);
    }
    return c.text('ok');
  });

  // ---- Mini App ----
  const miniApp = new Hono();
  const page = (c) => {
    c.header('Cache-Control', 'no-store');
    return c.html(miniAppPage());
  };
  miniApp.get('/', page);
  miniApp.use('/api/*', async (c, next) => {
    const user = verifyInitData(c.req.header('x-telegram-init-data'), token);
    if (!user) return c.json({ ok: false, error: 'Phiên Telegram không hợp lệ hoặc đã hết hạn. Hãy mở lại từ bot.' }, 401);
    if (!isAdmin(user.id)) {
      return c.json({ ok: false, error: `Tài khoản Telegram này (ID ${user.id}) không có quyền quản trị.` }, 403);
    }
    c.set('tgUser', user);
    c.header('Cache-Control', 'no-store');
    await next();
  });
  const limit = bodyLimit({ maxSize: 256 * 1024, onError: (c) => c.json({ ok: false, error: 'Nội dung quá lớn.' }, 413) });
  const readJson = async (c) => {
    try {
      return await c.req.json();
    } catch {
      return {};
    }
  };
  const summary = (l) => ({
    id: l.id,
    name: l.name,
    countryCode: l.countryCode,
    patternCount: l.patternCount,
    numberCount: l.numberCount,
    userCount: l.userCount,
    version: l.version,
    hidden: l.hidden,
    tags: l.tags,
    updatedAt: l.updatedAt,
  });
  const userName = (c) => c.get('tgUser').first_name || String(c.get('tgUser').id);

  /** Tóm tắt phân tích cho thẻ bản gửi ở hàng chờ: số dòng mới, đã có, đã có người khác gửi, và các dãy gợi ý. */
  const analysisSummary = (sub) => {
    const a = analyzePatterns(store, { countryCode: sub.countryCode, patterns: sub.patterns, excludeBatch: sub.id });
    return {
      fresh: a.items.filter((i) => i.status === 'new').length,
      known: a.items.filter((i) => i.status !== 'new').length,
      reported: a.items.filter((i) => i.others).length,
      ranges: a.ranges.map((r) => r.pattern),
    };
  };

  miniApp.get('/api/queue', (c) =>
    c.json({
      ok: true,
      maxNumbers: MAX_NUMBERS_PER_LIST,
      submissions: store.pendingSubmissions().map((s) => ({
        ...s,
        numberCount: numberCount(s.patterns),
        counts: describeCounts(s.patterns),
        scanCount: scanCount(s),
        analysis: analysisSummary(s),
      })),
      lists: store.allLists().map(summary),
    }),
  );
  miniApp.post('/api/submissions/:id/preview', limit, async (c) => {
    const b = await readJson(c);
    const r = previewMerge(store, c.req.param('id'), { target: b.target, patterns: b.patterns });
    return c.json(r, r.ok ? 200 : r.status);
  });
  miniApp.post('/api/submissions/:id', limit, async (c) => {
    const b = await readJson(c);
    const input = { action: b.action, target: b.target, version: b.version };
    if (b.action !== 'reject') Object.assign(input, { name: b.name, patterns: b.patterns, tags: b.tags });
    const r = resolveSubmission(store, c.req.param('id'), input, { events, by: userName(c) });
    return c.json(r.ok ? { ok: true, kind: r.kind, message: r.message, listId: r.list?.id } : r, r.ok ? 200 : r.status);
  });
  // Tab Gợi ý: phân tích từng dòng của bản gửi ?sub=id (đã có ở danh sách nào, ai gửi trước chưa, nên thêm số hay
  // thêm cả dãy), kèm tổng quan các dãy và số đáng thêm từ mọi bản gửi (src/analysis.js).
  miniApp.get('/api/repeats', (c) => {
    const sub = c.req.query('sub') ? store.getSubmission(Number(c.req.query('sub'))) : null;
    return c.json({
      ok: true,
      focus: sub
        ? {
            id: sub.id,
            name: sub.name,
            countryCode: sub.countryCode,
            ...analyzePatterns(store, { countryCode: sub.countryCode, patterns: sub.patterns, excludeBatch: sub.id }),
          }
        : null,
      overview: overview(store),
      lists: store.allLists().map(summary),
    });
  });
  miniApp.post('/api/lists/:id/preview-add', limit, async (c) => {
    const b = await readJson(c);
    const r = previewAdd(store, c.req.param('id'), { patterns: b.patterns, countryCode: b.countryCode });
    return c.json(r, r.ok ? 200 : r.status);
  });
  miniApp.post('/api/lists/:id/add', limit, async (c) => {
    const b = await readJson(c);
    const r = addToList(store, c.req.param('id'), { patterns: b.patterns, countryCode: b.countryCode, version: b.version });
    return c.json(r.ok ? { ok: true, message: r.message, added: r.added } : r, r.ok ? 200 : r.status);
  });
  miniApp.get('/api/lists', (c) => c.json({ ok: true, maxNumbers: MAX_NUMBERS_PER_LIST, lists: store.allLists().map(summary) }));
  miniApp.get('/api/lists/:id', (c) => {
    const l = store.getList(c.req.param('id'));
    return l ? c.json({ ok: true, list: l, stats: listStats(store, [l]).get(l.id) }) : c.json({ ok: false, error: 'Không có danh sách này.' }, 404);
  });
  miniApp.post('/api/lists/:id', limit, async (c) => {
    const b = await readJson(c);
    const r = editList(store, c.req.param('id'), {
      action: b.action,
      name: b.name,
      patterns: b.patterns,
      hidden: !!b.hidden,
      tags: b.tags,
      sources: b.sources,
    });
    return c.json(r.ok ? { ok: true, deleted: !!r.deleted, message: r.message } : r, r.ok ? 200 : r.status);
  });
  miniApp.notFound((c) => c.json({ ok: false, error: 'Không có đường dẫn này.' }, 404));

  async function setup() {
    await call('setWebhook', {
      url: `${base}/telegram/webhook`,
      secret_token: webhookSecret,
      allowed_updates: ['message', 'callback_query'],
    });
    await tryCall('setMyCommands', {
      commands: [
        { command: 'cho', description: 'Xem hàng chờ duyệt' },
        { command: 'thongke', description: 'Dùng thử, hết hạn và nhắc mua đã gửi' },
        { command: 'start', description: 'Trạng thái và nút mở trang quản trị' },
      ],
    });
    for (const chatId of admins) {
      await tryCall('setChatMenuButton', {
        chat_id: chatId,
        menu_button: { type: 'web_app', text: 'Quản trị', web_app: { url: appUrl() } },
      });
    }
  }

  return { events, webhook, miniApp, page, setup, flushDownloads, idle: () => Promise.all([...running]), webhookSecret };
}
