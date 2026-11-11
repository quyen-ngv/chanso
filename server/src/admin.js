import { Hono } from 'hono';
import { html, raw } from 'hono/html';
import { csrf } from 'hono/csrf';
import { getSignedCookie, setSignedCookie, deleteCookie } from 'hono/cookie';
import { createHash, timingSafeEqual } from 'node:crypto';
import { numberCount, MAX_NUMBERS_PER_LIST } from './patterns.js';
import { resolveSubmission, editList, NO_EVENTS } from './moderation.js';
import { TAGS, sourcesText } from './tags.js';
import { listStats } from './repeats.js';

/** Ô chọn tag; `tags_present` để phân biệt "bỏ hết tag" với form cũ không có ô tag. */
const tagBoxes = (selected) => html`<label>Tag phân loại</label>
  <input type="hidden" name="tags_present" value="1" />
  <div class="row" style="margin-top:0">
    ${TAGS.map(
      ([k, label]) =>
        html`<label style="font-weight:400;margin:0"
          ><input type="checkbox" name="tags" value="${k}" ${selected.includes(k) ? 'checked' : ''} /> ${label}</label
        >`,
    )}
  </div>`;
const formTags = (form) => (form.tags_present ? [form.tags ?? []].flat() : undefined);
const tagChips = (tags) => tags.map((t) => html` <span class="tag">${TAGS.find(([k]) => k === t)?.[1] ?? t}</span>`);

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
export function adminRoutes(store, { pin, sessionSecret, secureCookie, events = NO_EVENTS }) {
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
    const form = await c.req.parseBody({ all: true });
    const input = { action: form.action, target: form.target };
    if (form.action !== 'reject') Object.assign(input, { name: form.name, patterns: form.patterns, tags: formTags(form) });
    const r = resolveSubmission(store, id, input, { events, by: 'trang web' });
    if (r.ok || r.status === 404) {
      return c.redirect('/admin?msg=' + encodeURIComponent(r.ok ? r.message : r.error), 303);
    }
    if (r.status === 400) return c.text(r.error, 400);
    const draft = { id, name: form.name, text: form.patterns, tags: formTags(form) };
    return c.html(queuePage(store, { error: r.error, draft }), r.status);
  });

  // ---- Danh sách đã duyệt ----

  admin.get('/lists', (c) => c.html(listsPage(store, c.req.query('msg'))));

  admin.get('/lists/:id', (c) => {
    const list = store.getList(c.req.param('id'));
    if (!list) return c.notFound();
    return c.html(editPage(list, { msg: c.req.query('msg'), stats: listStats(store, [list]).get(list.id) }));
  });

  admin.post('/lists/:id', async (c) => {
    const list = store.getList(c.req.param('id'));
    if (!list) return c.notFound();
    const form = await c.req.parseBody({ all: true });
    const hidden = form.hidden === 'on';
    const tags = formTags(form);
    const r = editList(store, list.id, { action: form.action, name: form.name, patterns: form.patterns, hidden, tags, sources: form.sources });
    if (r.ok && r.deleted) return c.redirect('/admin/lists?msg=' + encodeURIComponent(r.message), 303);
    if (r.ok) return c.redirect(`/admin/lists/${list.id}?msg=` + encodeURIComponent(r.message), 303);
    const draft = { name: form.name, text: form.patterns, hidden, tags, sources: form.sources };
    return c.html(editPage(list, { error: r.error, draft, stats: listStats(store, [list]).get(list.id) }), r.status);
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
          <h2>${s.name} <span class="tag">${s.countryCode}</span>${s.verified ? html` <span class="tag">máy đã xác thực</span>` : ''}</h2>
          <div class="muted">
            Gửi ngày ${s.createdOn} · ${s.patterns.length} dãy · ${fmt(numberCount(s.patterns))} số${
              Object.values(s.origins).some((o) => o === 'scan')
                ? ` · ${Object.values(s.origins).filter((o) => o === 'scan').length} dãy từ ảnh chụp`
                : ''
            }
          </div>
          ${numberCount(s.patterns) > MAX_NUMBERS_PER_LIST
            ? html`<div class="msg err">Vượt giới hạn ${fmt(MAX_NUMBERS_PER_LIST)} số: bớt dãy trước khi duyệt.</div>`
            : ''}
          <label>Tên danh sách</label>
          <input type="text" name="name" maxlength="80" value="${d ? d.name : s.name}" />
          ${tagBoxes(d?.tags ?? s.tags)}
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
              <td><a href="/admin/lists/${l.id}">${l.name}</a>${l.hidden ? html` <span class="tag">ẩn</span>` : ''}${tagChips(l.tags)}</td>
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

function editPage(list, { msg, error, draft, stats } = {}) {
  return layout(
    list.name,
    html`<h1><span class="muted">#${list.id}</span> ${list.name} <span class="tag">${list.countryCode}</span></h1>
      ${flash(msg, error)}
      <form class="card" method="post" action="/admin/lists/${list.id}">
        <div class="muted">
          Mã <code>${list.id}</code> · phiên bản ${list.version} · ${list.patternCount} dãy ·
          ${fmt(list.numberCount)} số · ${fmt(list.userCount)} lượt tải · cập nhật ${list.updatedAt}
        </div>
        ${stats
          ? html`<div class="muted">
              Xác minh: ${fmt(stats.reporters)} người báo · ${fmt(stats.verified)} máy đã xác thực ·
              ${fmt(stats.scans)} máy gửi từ ảnh chụp · ${list.sources.length} nguồn web
            </div>`
          : ''}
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
        ${tagBoxes(draft?.tags ?? list.tags)}
        <label>Nguồn trên internet (mỗi dòng "tiêu đề | https://…" hoặc chỉ đường dẫn; app hiện là "nguồn web")</label>
        <textarea name="sources" rows="3" style="min-height:72px">
${draft?.sources ?? sourcesText(list.sources)}</textarea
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
