import { Hono } from 'hono';
import { html, raw } from 'hono/html';
import { csrf } from 'hono/csrf';
import { getSignedCookie, setSignedCookie, deleteCookie } from 'hono/cookie';
import { createHash, timingSafeEqual } from 'node:crypto';
import { cleanPatterns, numberCount, numberLimitError, splitPatternText, MAX_NUMBERS_PER_LIST } from './patterns.js';
import { cleanName } from './api.js';

const COOKIE = 'chanso_admin';
const SESSION_HOURS = 12;
export const PIN_RE = /^\d{8}$/;
// Chống đoán PIN (10^8 khả năng): mỗi IP sai 5 lần trong 15 phút thì bị chặn tới hết 15 phút;
// cả máy chủ sai 30 lần trong 1 giờ thì khoá đăng nhập với mọi người tới hết giờ đó.
const IP_MAX_FAILS = 5;
const IP_WINDOW_MS = 15 * 60 * 1000;
const GLOBAL_MAX_FAILS = 30;
const GLOBAL_WINDOW_MS = 60 * 60 * 1000;

const sha256 = (s) => createHash('sha256').update(s).digest();
const fmt = (n) => n.toLocaleString('vi-VN');

function pinMatches(input, pin) {
  return timingSafeEqual(sha256(String(input ?? '')), sha256(pin));
}

/** Đếm lần sai trong một cửa sổ thời gian, chỉ trong bộ nhớ. */
class FailCounter {
  constructor(max, windowMs) {
    this.max = max;
    this.windowMs = windowMs;
    this.map = new Map();
  }
  #rec(key, now) {
    const r = this.map.get(key);
    if (r && now - r.first < this.windowMs) return r;
    this.map.delete(key);
    return null;
  }
  blocked(key, now) {
    const r = this.#rec(key, now);
    return !!r && r.count >= this.max;
  }
  hit(key, now) {
    const r = this.#rec(key, now);
    if (r) r.count++;
    else this.map.set(key, { first: now, count: 1 });
    if (this.map.size > 10000) this.map.clear(); // không để bộ nhớ phình khi bị dò từ nhiều IP
  }
  reset(key) {
    this.map.delete(key);
  }
}

/** Trang quản trị: /admin. Đăng nhập bằng mã PIN 8 chữ số (ADMIN_PIN). */
export function adminRoutes(store, { pin, sessionSecret, secureCookie }) {
  if (!PIN_RE.test(pin ?? '')) throw new Error('ADMIN_PIN phải gồm đúng 8 chữ số.');
  const admin = new Hono();
  // Đổi PIN thì mọi phiên cũ hết hiệu lực.
  const secret = sha256(sessionSecret + '|' + pin).toString('hex');
  // Đếm lần nhập sai theo IP, chỉ trong bộ nhớ, không ghi ra đĩa.
  const ipFails = new FailCounter(IP_MAX_FAILS, IP_WINDOW_MS);
  const allFails = new FailCounter(GLOBAL_MAX_FAILS, GLOBAL_WINDOW_MS);

  admin.use(
    '*',
    csrf({
      origin: (origin, c) => {
        try {
          return new URL(origin).host === c.req.header('host');
        } catch {
          return false;
        }
      },
    }),
  );

  // Sau Cloudflare Tunnel thì IP thật nằm ở CF-Connecting-IP; sau Caddy là X-Forwarded-For.
  const clientKey = (c) =>
    c.req.header('cf-connecting-ip') ||
    (c.req.header('x-forwarded-for') ?? '').split(',')[0].trim() ||
    'local';

  admin.get('/login', (c) => c.html(loginPage()));

  admin.post('/login', async (c) => {
    const key = clientKey(c);
    const now = Date.now();
    if (ipFails.blocked(key, now) || allFails.blocked('*', now)) {
      return c.html(loginPage('Nhập sai quá nhiều lần. Hãy đợi rồi thử lại.'), 429);
    }
    const form = await c.req.parseBody();
    if (!pinMatches(form.pin, pin)) {
      ipFails.hit(key, now);
      allFails.hit('*', now);
      console.warn('Đăng nhập quản trị: sai PIN.');
      await new Promise((r) => setTimeout(r, 500));
      return c.html(loginPage('Sai mã PIN.'), 401);
    }
    ipFails.reset(key);
    const exp = now + SESSION_HOURS * 3600 * 1000;
    await setSignedCookie(c, COOKIE, String(exp), secret, {
      path: '/admin',
      httpOnly: true,
      secure: secureCookie,
      sameSite: 'Strict',
      maxAge: SESSION_HOURS * 3600,
    });
    return c.redirect('/admin', 303);
  });

  // Mọi trang còn lại cần đăng nhập.
  admin.use('*', async (c, next) => {
    const v = await getSignedCookie(c, secret, COOKIE);
    if (!v || Number(v) < Date.now()) return c.redirect('/admin/login', 303);
    await next();
  });

  admin.post('/logout', (c) => {
    deleteCookie(c, COOKIE, { path: '/admin' });
    return c.redirect('/admin/login', 303);
  });

  // ---- Hàng chờ ----

  admin.get('/', (c) => c.html(queuePage(store, { msg: c.req.query('msg') })));

  admin.post('/submissions/:id', async (c) => {
    const id = Number(c.req.param('id'));
    const sub = store.getSubmission(id);
    if (!sub) return c.redirect('/admin?msg=' + encodeURIComponent('Bản gửi không còn trong hàng chờ.'), 303);
    const form = await c.req.parseBody();
    const action = form.action;

    if (action === 'reject') {
      store.deleteSubmission(id);
      return c.redirect('/admin?msg=' + encodeURIComponent(`Đã từ chối “${sub.name}”.`), 303);
    }

    const name = cleanName(form.name);
    const { valid, invalid } = cleanPatterns(splitPatternText(form.patterns));
    const draft = { id, name: form.name, text: form.patterns };
    if (invalid.length) {
      const err = 'Dãy không hợp lệ: ' + invalid.map((i) => `${i.input} (${i.reason})`).join(', ');
      return c.html(queuePage(store, { error: err, draft }), 422);
    }
    if (!valid.length) return c.html(queuePage(store, { error: 'Không còn dãy số nào.', draft }), 422);

    if (action === 'approve') {
      if (!name) return c.html(queuePage(store, { error: 'Cần tên danh sách.', draft }), 422);
      const limitErr = numberLimitError(valid);
      if (limitErr) return c.html(queuePage(store, { error: limitErr, draft }), 422);
      const list = store.tx(() => {
        const l = store.createList({ name, countryCode: sub.countryCode, patterns: valid });
        store.deleteSubmission(id);
        return l;
      });
      return c.redirect('/admin?msg=' + encodeURIComponent(`Đã duyệt “${list.name}” (${list.countryCode}).`), 303);
    }

    if (action === 'merge') {
      const target = store.getList(String(form.target ?? ''));
      if (!target || target.countryCode !== sub.countryCode) {
        return c.html(queuePage(store, { error: 'Chọn danh sách cùng nước để gộp vào.', draft }), 422);
      }
      const merged = [...new Set([...target.patterns, ...valid])];
      const limitErr = numberLimitError(merged);
      if (limitErr) {
        return c.html(queuePage(store, { error: `Gộp vào “${target.name}”: ${limitErr}`, draft }), 422);
      }
      const before = target.patternCount;
      const list = store.tx(() => {
        const l = store.mergeIntoList(target.id, valid);
        store.deleteSubmission(id);
        return l;
      });
      const added = list.patternCount - before;
      return c.redirect(
        '/admin?msg=' +
          encodeURIComponent(`Đã gộp vào “${list.name}”: thêm ${added} dãy, phiên bản ${list.version}.`),
        303,
      );
    }
    return c.text('Hành động không rõ.', 400);
  });

  // ---- Danh sách đã duyệt ----

  admin.get('/lists', (c) => c.html(listsPage(store, c.req.query('msg'))));

  admin.get('/lists/:id', (c) => {
    const list = store.getList(c.req.param('id'));
    if (!list) return c.notFound();
    return c.html(editPage(list, { msg: c.req.query('msg') }));
  });

  admin.post('/lists/:id', async (c) => {
    const list = store.getList(c.req.param('id'));
    if (!list) return c.notFound();
    const form = await c.req.parseBody();
    if (form.action === 'delete') {
      store.deleteList(list.id);
      return c.redirect('/admin/lists?msg=' + encodeURIComponent(`Đã xoá “${list.name}”.`), 303);
    }
    const name = cleanName(form.name);
    const { valid, invalid } = cleanPatterns(splitPatternText(form.patterns));
    const draft = { name: form.name, text: form.patterns, hidden: form.hidden === 'on' };
    if (!name) return c.html(editPage(list, { error: 'Cần tên danh sách.', draft }), 422);
    if (invalid.length) {
      const err = 'Dãy không hợp lệ: ' + invalid.map((i) => `${i.input} (${i.reason})`).join(', ');
      return c.html(editPage(list, { error: err, draft }), 422);
    }
    if (!valid.length) return c.html(editPage(list, { error: 'Danh sách cần ít nhất một dãy số.', draft }), 422);
    const limitErr = numberLimitError(valid);
    if (limitErr) return c.html(editPage(list, { error: limitErr, draft }), 422);
    const updated = store.updateList(list.id, { name, patterns: valid, hidden: form.hidden === 'on' });
    const msg =
      updated.version !== list.version ? `Đã lưu, phiên bản ${updated.version}.` : 'Đã lưu (dãy số không đổi).';
    return c.redirect(`/admin/lists/${list.id}?msg=` + encodeURIComponent(msg), 303);
  });

  return admin;
}

// ---------------- Giao diện ----------------

const CSS = `
:root{--bg:#f6f7f9;--card:#fff;--text:#1b1f24;--muted:#667085;--line:#e3e6ea;--accent:#0b6bcb;--ok:#127a3a;--bad:#b42318;--warnbg:#fff4e5}
@media (prefers-color-scheme:dark){:root{--bg:#111418;--card:#1a1e23;--text:#e8eaed;--muted:#9aa4b2;--line:#2c323a;--accent:#5aa9ff;--ok:#4cc27a;--bad:#ff7a6e;--warnbg:#3a2a10}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
header{display:flex;gap:16px;align-items:center;flex-wrap:wrap;padding:12px 16px;border-bottom:1px solid var(--line);background:var(--card)}
header b{font-size:18px}header a{color:var(--accent);text-decoration:none}header form{margin-left:auto}
main{max-width:900px;margin:0 auto;padding:16px}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px;margin:0 0 16px}
.muted{color:var(--muted);font-size:14px}h1{font-size:22px;margin:4px 0 16px}h2{font-size:18px;margin:0 0 4px}
label{display:block;font-weight:600;margin:12px 0 4px}
input[type=text],input[type=password],textarea,select{width:100%;font:inherit;padding:8px 10px;border:1px solid var(--line);border-radius:8px;background:var(--bg);color:var(--text)}
textarea{font-family:ui-monospace,Menlo,monospace;min-height:140px}
.row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:12px}.row select{flex:1;min-width:180px;width:auto}
button{font:inherit;padding:8px 14px;border-radius:8px;border:1px solid var(--line);background:var(--card);color:var(--text);cursor:pointer}
button.primary{background:var(--accent);border-color:var(--accent);color:#fff}button.danger{color:var(--bad);border-color:var(--bad)}
.msg{padding:10px 14px;border-radius:8px;margin-bottom:16px;background:var(--card);border-left:4px solid var(--ok)}
.err{border-left-color:var(--bad);background:var(--warnbg)}
table{width:100%;border-collapse:collapse}td,th{text-align:left;padding:8px;border-bottom:1px solid var(--line);vertical-align:top}
td a{color:var(--accent)}.tag{font-size:12px;padding:2px 8px;border-radius:99px;border:1px solid var(--line)}
.scroll{overflow-x:auto}
`;

function layout(title, body, { nav = true } = {}) {
  return html`<!doctype html>
    <html lang="vi">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="robots" content="noindex" />
        <title>${title} · chanso</title>
        <style>
          ${raw(CSS)}
        </style>
      </head>
      <body>
        ${nav
          ? html`<header>
              <b>chanso</b><a href="/admin">Hàng chờ</a><a href="/admin/lists">Danh sách</a>
              <form method="post" action="/admin/logout"><button>Đăng xuất</button></form>
            </header>`
          : ''}
        <main>${body}</main>
      </body>
    </html>`;
}

const flash = (msg, error) => html`${msg ? html`<div class="msg">${msg}</div>` : ''}${
  error ? html`<div class="msg err">${error}</div>` : ''
}`;

function loginPage(error) {
  return layout(
    'Đăng nhập',
    html`<div class="card" style="max-width:380px;margin:48px auto">
      <h1>Quản trị chanso</h1>
      ${flash(null, error)}
      <form method="post" action="/admin/login">
        <label for="pin">Mã PIN (8 chữ số)</label>
        <input
          id="pin"
          type="password"
          name="pin"
          inputmode="numeric"
          pattern="[0-9]{8}"
          minlength="8"
          maxlength="8"
          autocomplete="current-password"
          autofocus
          required
          style="letter-spacing:.3em;font-variant-numeric:tabular-nums"
        />
        <div class="row"><button class="primary">Đăng nhập</button></div>
      </form>
    </div>`,
    { nav: false },
  );
}

function queuePage(store, { msg, error, draft } = {}) {
  const subs = store.pendingSubmissions();
  const listsByCountry = new Map();
  const targets = (cc) => {
    if (!listsByCountry.has(cc)) listsByCountry.set(cc, store.listsForCountry(cc));
    return listsByCountry.get(cc);
  };
  return layout(
    'Hàng chờ',
    html`<h1>Hàng chờ duyệt (${subs.length})</h1>
      ${flash(msg, error)}
      ${subs.length === 0 ? html`<p class="muted">Không có bản gửi nào đang chờ.</p>` : ''}
      ${subs.map((s) => {
        const d = draft?.id === s.id ? draft : null;
        const lists = targets(s.countryCode);
        return html`<form class="card" method="post" action="/admin/submissions/${s.id}">
          <h2>${s.name} <span class="tag">${s.countryCode}</span></h2>
          <div class="muted">
            Gửi ngày ${s.createdOn} · ${s.patterns.length} dãy · ${fmt(numberCount(s.patterns))} số
          </div>
          ${numberCount(s.patterns) > MAX_NUMBERS_PER_LIST
            ? html`<div class="msg err">Vượt giới hạn ${fmt(MAX_NUMBERS_PER_LIST)} số: bớt dãy trước khi duyệt.</div>`
            : ''}
          <label>Tên danh sách</label>
          <input type="text" name="name" maxlength="80" value="${d ? d.name : s.name}" />
          <label>Dãy số (mỗi dòng một dãy, có thể sửa trước khi duyệt)</label>
          <textarea name="patterns" rows="${Math.min(14, s.patterns.length + 1)}">
${d ? d.text : s.patterns.join('\n')}</textarea
          >
          <div class="row">
            <button class="primary" name="action" value="approve">Duyệt thành danh sách mới</button>
            <button class="danger" name="action" value="reject" formnovalidate>Từ chối</button>
          </div>
          ${lists.length
            ? html`<div class="row">
                <select name="target" aria-label="Gộp vào danh sách">
                  ${lists.map(
                    (l) =>
                      html`<option value="${l.id}">#${l.id} ${l.name} (${l.patternCount} dãy, ${fmt(l.numberCount)} số, v${l.version})</option>`,
                  )}
                </select>
                <button name="action" value="merge">Gộp vào danh sách này</button>
              </div>`
            : ''}
        </form>`;
      })}`,
  );
}

function listsPage(store, msg) {
  const lists = store.allLists();
  return layout(
    'Danh sách',
    html`<h1>Danh sách đã duyệt (${lists.length})</h1>
      ${flash(msg)}
      <div class="card scroll">
        <table>
          <tr>
            <th>Mã</th>
            <th>Tên</th>
            <th>Nước</th>
            <th>Dãy</th>
            <th>Số</th>
            <th>Lượt tải</th>
            <th>Phiên bản</th>
            <th>Cập nhật</th>
          </tr>
          ${lists.map(
            (l) => html`<tr>
              <td class="muted">#${l.id}</td>
              <td><a href="/admin/lists/${l.id}">${l.name}</a>${l.hidden ? html` <span class="tag">ẩn</span>` : ''}</td>
              <td>${l.countryCode}</td>
              <td>${l.patternCount}</td>
              <td>${fmt(l.numberCount)}${l.numberCount > MAX_NUMBERS_PER_LIST ? html` <span class="tag">vượt giới hạn</span>` : ''}</td>
              <td>${fmt(l.userCount)}</td>
              <td>${l.version}</td>
              <td class="muted">${l.updatedAt.slice(0, 10)}</td>
            </tr>`,
          )}
        </table>
      </div>`,
  );
}

function editPage(list, { msg, error, draft } = {}) {
  return layout(
    list.name,
    html`<h1><span class="muted">#${list.id}</span> ${list.name} <span class="tag">${list.countryCode}</span></h1>
      ${flash(msg, error)}
      <form class="card" method="post" action="/admin/lists/${list.id}">
        <div class="muted">
          Mã <code>${list.id}</code> · phiên bản ${list.version} · ${list.patternCount} dãy ·
          ${fmt(list.numberCount)} số · ${fmt(list.userCount)} lượt tải · cập nhật ${list.updatedAt}
        </div>
        ${list.numberCount > MAX_NUMBERS_PER_LIST
          ? html`<div class="msg err">
              Danh sách nở ra ${fmt(list.numberCount)} số, vượt giới hạn ${fmt(MAX_NUMBERS_PER_LIST)}: app đang không thấy
              danh sách này cho tới khi bớt dãy.
            </div>`
          : ''}
        <label>Tên danh sách</label>
        <input type="text" name="name" maxlength="80" value="${draft ? draft.name : list.name}" required />
        <label>Dãy số (mỗi dòng một dãy; tối đa ${fmt(MAX_NUMBERS_PER_LIST)} số khi nở ra; đổi dãy số thì phiên bản tăng 1)</label>
        <textarea name="patterns" rows="${Math.min(20, list.patternCount + 2)}">
${draft ? draft.text : list.patterns.join('\n')}</textarea
        >
        <label
          ><input type="checkbox" name="hidden" ${(draft ? draft.hidden : list.hidden) ? 'checked' : ''} /> Ẩn khỏi
          app</label
        >
        <div class="row">
          <button class="primary" name="action" value="save">Lưu</button>
          <button
            class="danger"
            name="action"
            value="delete"
            formnovalidate
            onclick="return confirm('Xoá hẳn danh sách này?')"
          >
            Xoá
          </button>
        </div>
      </form>`,
  );
}
