// Trang Mini App quản trị (mở từ bot Telegram). Mọi dữ liệu lấy qua /tg/api kèm initData, không dùng cookie.
// Tên danh sách do người dùng app gửi lên: luôn đưa vào trang bằng textContent, không ghép HTML.
import { TAGS } from './tags.js';

const CSS = `
:root{--bg:#f5f5f7;--card:#fff;--text:#1d1d1f;--hint:#6e6e73;--accent:#0071e3;--accent-text:#fff;--link:#0066cc;--bad:#d70015;--ok:#248a3d;--warn:#bf4800;--line:#d2d2d7;--fill:#e8e8ed;--nav:rgba(245,245,247,.82)}
:root[data-theme=dark]{--bg:#000;--card:#1c1c1e;--text:#f5f5f7;--hint:#a1a1a6;--accent:#0a84ff;--link:#2997ff;--bad:#ff453a;--ok:#30d158;--warn:#ff9f0a;--line:#38383a;--fill:#2c2c2e;--nav:rgba(0,0,0,.78)}
*{box-sizing:border-box}
html,body{margin:0;background:var(--bg);color:var(--text);font:16px/1.45 -apple-system,BlinkMacSystemFont,"SF Pro Text","Helvetica Neue",Helvetica,Arial,sans-serif;letter-spacing:-.011em;-webkit-font-smoothing:antialiased}
.tabs{position:sticky;top:0;z-index:2;padding:10px 16px;background:var(--nav);-webkit-backdrop-filter:saturate(180%) blur(20px);backdrop-filter:saturate(180%) blur(20px)}
.tabs .seg{display:flex;gap:2px;padding:2px;border-radius:10px;background:var(--fill);max-width:728px;margin:0 auto}
.tabs button{flex:1;padding:7px 0;border:0;border-radius:8px;background:transparent;color:var(--text);font:inherit;font-size:14px;font-weight:500}
.tabs button.on{background:var(--card);font-weight:600;box-shadow:0 1px 3px rgba(0,0,0,.14)}
main{padding:8px 16px 48px;max-width:760px;margin:0 auto}
.card{background:var(--card);border-radius:18px;padding:18px;margin:0 0 14px;transition:box-shadow .3s}
.card.focus{box-shadow:0 0 0 2px var(--accent)}
h1{font-size:26px;line-height:1.15;font-weight:700;letter-spacing:-.022em;margin:2px 0 8px;word-break:break-word}
h2{font-size:20px;line-height:1.2;font-weight:700;letter-spacing:-.018em;margin:0 0 4px;word-break:break-word}
h3{font-size:17px;font-weight:600;margin:0 0 4px;word-break:break-word}
.hint{color:var(--hint);font-size:14px;letter-spacing:0}
.tag{display:inline-block;font-size:12px;font-weight:600;letter-spacing:0;padding:2px 8px;border-radius:99px;background:var(--fill);color:var(--hint);margin-left:6px;vertical-align:2px}
.tag.new{background:rgba(36,138,61,.14);color:var(--ok)}.tag.has{background:rgba(191,72,0,.13);color:var(--warn)}
label{display:block;font-size:13px;font-weight:600;color:var(--hint);letter-spacing:0;margin:14px 0 6px}
input[type=text],textarea,select{width:100%;font:inherit;padding:11px 12px;border:1px solid var(--line);border-radius:12px;background:var(--card);color:var(--text);outline:0}
input[type=text]:focus,textarea:focus,select:focus{border-color:var(--accent);box-shadow:0 0 0 4px rgba(0,125,250,.22)}
/* iPhone tự phóng to khi chạm vào ô nhập có chữ dưới 16px, nên mọi ô nhập giữ đúng 16px. */
textarea{font:16px/1.45 "SF Mono",ui-monospace,Menlo,monospace;letter-spacing:0;min-height:110px;resize:vertical}
.row{display:flex;gap:8px;margin-top:14px;flex-wrap:wrap}.row>*{flex:1}.row select{flex:2;min-width:0}
button{font:inherit;padding:11px 16px;border-radius:980px;border:0;background:var(--fill);color:var(--text);font-weight:500}
button.primary{background:var(--accent);color:var(--accent-text)}
button.danger{color:var(--bad)}button:disabled{opacity:.45}
button.link{background:none;padding:0;color:var(--link);font-size:14px;font-weight:400;border-radius:0}
.warn{margin-top:12px;padding:10px 12px;border-radius:12px;background:rgba(215,0,21,.1);color:var(--bad);font-size:14px}
.err{margin-top:10px;color:var(--bad);font-size:14px}
.item{display:flex;align-items:center;gap:12px;padding:13px 18px;border-bottom:1px solid var(--line);cursor:pointer}
.item:last-child{border-bottom:0}label.item{margin:0;font-size:inherit;font-weight:400;color:inherit;letter-spacing:inherit}
.item input[type=checkbox],.check input{width:22px;height:22px;flex:none;accent-color:var(--accent)}
.item .grow{flex:1;min-width:0}.item b{display:block;word-break:break-word;font-weight:600}
.item.top{align-items:flex-start}.item.top input{margin-top:2px}
.list{padding:0;overflow:hidden}.empty{text-align:center;color:var(--hint);padding:48px 16px}
.check{display:flex;align-items:center;gap:10px;margin-top:14px;font-weight:500;color:var(--text);font-size:16px}
.chips{display:flex;flex-wrap:wrap;gap:6px}.chip{padding:7px 13px;border-radius:99px;background:var(--fill);font-weight:500;font-size:14px}
.chip.on{background:var(--accent);color:var(--accent-text)}
.badge{color:var(--ok);font-weight:600}
.pv{margin-top:14px;border-radius:14px;padding:14px;background:var(--bg)}
.sec{font-size:13px;font-weight:600;color:var(--hint);letter-spacing:0;margin:14px 0 4px}
.group{font-size:13px;font-weight:600;color:var(--hint);letter-spacing:0;text-transform:uppercase;padding:16px 18px 6px}
.group+.item{border-top:0}
.ln{font:14px/1.6 "SF Mono",ui-monospace,Menlo,monospace;letter-spacing:0;word-break:break-all}
.ln .why{font:13px/1.4 -apple-system,system-ui,sans-serif;color:var(--hint);margin-left:8px}
.ln .len{color:var(--hint);margin-left:1ch}.ln.del .len{text-decoration:none;display:inline-block}.ln .why.new{color:var(--ok)}
.pat{font:600 17px/1.3 "SF Mono",ui-monospace,Menlo,monospace;letter-spacing:0;word-break:break-all}
.picks{max-height:45vh;overflow:auto;margin-top:8px;border:1px solid var(--line);border-radius:12px}.pick{padding:9px 12px}
.ln .tag{font:600 12px -apple-system,system-ui,sans-serif}.ln.add{color:var(--ok)}.ln.del{color:var(--bad);text-decoration:line-through}.ln.del .why{text-decoration:none;display:inline-block}
details{margin-top:12px}summary{cursor:pointer;font-weight:500;font-size:14px;color:var(--link)}
.item details{margin-top:6px}.fold{padding:0 18px 14px}
.full{margin-top:6px;max-height:50vh;overflow:auto;padding:10px 12px;border-radius:12px;background:var(--bg)}
.stats{display:flex;gap:8px;margin-top:12px}.stat{flex:1;background:var(--bg);border-radius:12px;padding:10px 12px}
.stat b{display:block;font-size:22px;line-height:1.1;font-weight:700;letter-spacing:-.02em}.stat span{font-size:12px;color:var(--hint);letter-spacing:0}
.stat.new b{color:var(--ok)}
#toast{position:fixed;left:16px;right:16px;bottom:18px;z-index:5;padding:13px 16px;border-radius:14px;background:rgba(29,29,31,.94);color:#fff;font-size:15px;opacity:0;transform:translateY(10px);transition:.25s;pointer-events:none}
#toast.show{opacity:1;transform:none}
`;

const SCRIPT = String.raw`(() => {
const tg = window.Telegram && window.Telegram.WebApp;
const initData = (tg && tg.initData) || '';
if (tg) { tg.ready(); tg.expand(); }
// Sáng/tối theo Telegram; mở ngoài Telegram thì theo máy.
const applyTheme = () => {
  const dark = tg && tg.colorScheme ? tg.colorScheme === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
};
applyTheme();
if (tg && tg.onEvent) tg.onEvent('themeChanged', applyTheme);
const params = new URLSearchParams(location.search);
const view = document.getElementById('view');
const fmt = (n) => Number(n).toLocaleString('vi-VN');
// Số ký tự của một dãy, vd. 02038xxxxxx (11): dễ thấy dãy thiếu hay thừa chữ số.
const len = (x) => h('span', { class: 'len' }, '(' + x.length + ')');
let tab = params.get('list') ? 'lists' : params.get('tab') === 'repeats' ? 'repeats' : 'queue';
// ?tab=repeats&sub=id: mở tab Số trùng, chọn sẵn các dòng của bản gửi đó.
let repeatSub = tab === 'repeats' ? params.get('sub') : null;
let focusSub = tab === 'queue' ? params.get('sub') : null;
let openList = params.get('list');

function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'value') el.value = v;
    else if (k === 'checked') el.checked = !!v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) el.append(kid instanceof Node ? kid : String(kid));
  return el;
}

async function api(path, body) {
  try {
    const res = await fetch('/tg/api' + path, {
      method: body ? 'POST' : 'GET',
      headers: Object.assign({ 'x-telegram-init-data': initData }, body ? { 'content-type': 'application/json' } : {}),
      body: body ? JSON.stringify(body) : undefined,
    });
    const d = await res.json().catch(() => ({}));
    return Object.assign({ ok: res.ok, error: res.ok ? null : 'Lỗi máy chủ (' + res.status + ').' }, d, { status: res.status });
  } catch {
    return { ok: false, error: 'Không kết nối được máy chủ.' };
  }
}

let toastTimer;
function toast(text) {
  const t = document.getElementById('toast');
  t.textContent = text;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}
const haptic = (kind) => { try { tg.HapticFeedback.notificationOccurred(kind); } catch {} };
function confirmBox(text) {
  return new Promise((ok) => (tg && tg.showConfirm ? tg.showConfirm(text, ok) : ok(window.confirm(text))));
}

function setTabs() {
  document.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
  if (tg) tg.BackButton[openList && tab === 'lists' ? 'show' : 'hide']();
}

function fail(msg) {
  view.replaceChildren(h('div', { class: 'empty' }, msg));
}

async function render() {
  setTabs();
  if (!initData) return fail('Mở trang này từ nút “Quản trị” trong bot Telegram của Chanso.');
  if (tab === 'queue') return renderQueue();
  if (tab === 'repeats') return renderRepeats();
  if (openList) return renderList(openList);
  return renderLists();
}

async function renderQueue() {
  const d = await api('/queue');
  if (!d.ok) return fail(d.error);
  document.getElementById('qn').textContent = d.submissions.length ? '(' + d.submissions.length + ')' : '';
  if (!d.submissions.length) {
    if (focusSub) toast('Bản gửi #' + focusSub + ' đã được xử lý.');
    focusSub = null;
    return view.replaceChildren(h('div', { class: 'empty' }, 'Không có bản gửi nào đang chờ.'));
  }
  view.replaceChildren(...d.submissions.map((s) => subCard(s, d.lists.filter((l) => l.countryCode === s.countryCode), d.maxNumbers)));
  if (focusSub) {
    const el = document.getElementById('sub-' + focusSub);
    if (el) { el.classList.add('focus'); el.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
    else toast('Bản gửi #' + focusSub + ' đã được xử lý.');
    focusSub = null;
  }
}

function lines(items, cls, max) {
  const shown = items.slice(0, max).map(cls);
  if (items.length > max) shown.push(h('div', { class: 'hint' }, '… và ' + fmt(items.length - max) + ' dòng nữa'));
  return shown;
}

function previewBox(p, onMerge, onCancel, opts) {
  opts = opts || {};
  const addedSet = new Set(p.added);
  const dup = p.skipped.filter((x) => !x.by);
  const covered = p.skipped.filter((x) => x.by);
  const why = (x) => h('span', { class: 'why' }, x.by ? 'nằm trong ' + x.by : 'đã có');
  const mergeBtn = h('button', { class: 'primary', onclick: () => onMerge(mergeBtn) }, (opts.confirm || 'Gộp vào #') + p.target.id);
  if (p.limitError) mergeBtn.disabled = true;
  return h('div', { class: 'pv' },
    h('h3', {}, (opts.title || 'Xem trước: gộp vào #') + p.target.id + ' “' + p.target.name + '”'),
    h('div', { class: 'hint' }, 'Bây giờ: ' + p.target.counts + ' · v' + p.target.version),
    h('div', { class: 'hint' }, (opts.after || 'Sau khi gộp: ') + p.after.counts + ' · v' + p.after.version),
    opts.picker || null,
    p.limitError ? h('div', { class: 'warn' }, p.limitError) : null,
    p.changed ? null : h('div', { class: 'warn' }, opts.unchanged || 'Danh sách không đổi: mọi dòng gửi lên đã có. Gộp chỉ xoá bản gửi khỏi hàng chờ.'),
    p.added.length ? [h('div', { class: 'sec' }, 'Thêm mới (' + fmt(p.added.length) + ')'),
      lines(p.added, (x) => h('div', { class: 'ln add' }, '+ ' + x, len(x)), 200)] : null,
    p.removed.length ? [h('div', { class: 'sec' }, 'Bỏ khỏi danh sách vì dãy mới đã chứa (' + fmt(p.removed.length) + ')'),
      lines(p.removed, (x) => h('div', { class: 'ln del' }, x.pattern, len(x.pattern), why(x)), 200)] : null,
    covered.length ? [h('div', { class: 'sec' }, 'Không thêm vì nằm trong dãy khác (' + fmt(covered.length) + ')'),
      lines(covered, (x) => h('div', { class: 'ln' }, x.pattern, len(x.pattern), why(x)), 200)] : null,
    dup.length ? [h('div', { class: 'sec' }, 'Không thêm vì đã có (' + fmt(dup.length) + ')'),
      lines(dup, (x) => h('div', { class: 'ln' }, x.pattern, len(x.pattern)), 200)] : null,
    h('details', {},
      h('summary', {}, (opts.full || 'Toàn bộ danh sách sau khi gộp (') + fmt(p.after.patternCount) + ' dòng)'),
      h('div', { class: 'full' }, p.after.patterns.map((x) =>
        h('div', { class: addedSet.has(x) ? 'ln add' : 'ln' }, (addedSet.has(x) ? '+ ' : '  ') + x, len(x))))),
    h('div', { class: 'row' }, mergeBtn, h('button', { onclick: onCancel }, 'Huỷ')));
}

// Bộ tag cố định (src/tags.js), máy chủ đưa vào trang: [[mã, nhãn], …].
const TAGS = window.CHANSO_TAGS || [];
const tagLabel = (t) => (TAGS.find((x) => x[0] === t) || [t, t])[1];
const tagChips = (tags) => (tags || []).map((t) => h('span', { class: 'tag' }, tagLabel(t)));
/** Ô chọn tag dạng nút bật/tắt; value() trả mảng mã theo thứ tự TAGS. */
function tagPicker(selected) {
  const on = new Set(selected || []);
  const el = h('div', { class: 'chips' }, TAGS.map(([k, label]) => {
    const b = h('button', { type: 'button', class: 'chip' + (on.has(k) ? ' on' : '') }, label);
    b.addEventListener('click', () => { if (on.has(k)) on.delete(k); else on.add(k); b.classList.toggle('on', on.has(k)); });
    return b;
  }));
  return { el, value: () => TAGS.map((x) => x[0]).filter((k) => on.has(k)) };
}

// Tóm tắt phân tích của một bản gửi: bao nhiêu dòng mới, bao nhiêu đã có, có gợi ý dãy không.
function analysisBox(s) {
  const a = s.analysis;
  if (!a) return null;
  const stat = (n, text, cls) => h('div', { class: 'stat' + (cls ? ' ' + cls : '') }, h('b', {}, fmt(n)), h('span', {}, text));
  return h('div', {},
    h('div', { class: 'stats' }, stat(a.fresh, 'chưa có ở đâu', a.fresh ? 'new' : ''), stat(a.known, 'đã có trong danh sách'), stat(a.reported, 'đã có người gửi')),
    a.ranges.length ? h('div', { class: 'hint', style: 'margin-top:10px' }, 'Gợi ý thêm cả dãy: ',
      a.ranges.map((r, i) => [i ? ', ' : '', h('span', { class: 'ln' }, r)])) : null,
    h('div', { style: 'margin-top:10px' }, h('button', { class: 'link', onclick: () => { tab = 'repeats'; repeatSub = String(s.id); render(); window.scrollTo(0, 0); } }, 'Xem phân tích từng dòng ›')));
}

function subCard(s, targets, maxNumbers) {
  const tags = tagPicker(s.tags);
  const name = h('input', { type: 'text', maxlength: 80, value: s.name });
  const pats = h('textarea', { rows: Math.min(12, s.patterns.length + 1) });
  pats.value = s.patterns.join('\n');
  const err = h('div', { class: 'err' });
  const pv = h('div', {});
  // Dòng chọn để gộp trong khung xem trước: null là chưa xem trước (gộp mọi dòng trong ô).
  let picked = null;
  let submitted = [];
  const clearPreview = () => { picked = null; pv.replaceChildren(); };
  const select = targets.length
    ? h('select', { 'aria-label': 'Gộp vào danh sách', onchange: clearPreview }, targets.map((l) =>
        h('option', { value: l.id }, '#' + l.id + ' ' + l.name + ' (' + l.patternCount + ' dãy, v' + l.version + ')')))
    : null;
  pats.addEventListener('input', clearPreview);
  const card = h('div', { class: 'card', id: 'sub-' + s.id });
  const buttons = [];
  const busy = (on) => buttons.forEach((b) => (b.disabled = on));
  const act = async (action, extra) => {
    if (action === 'reject' && !(await confirmBox('Từ chối “' + s.name + '”? Bản gửi sẽ bị xoá.'))) return;
    busy(true);
    err.textContent = '';
    const body = Object.assign({ action }, extra);
    if (action !== 'reject') Object.assign(body, { name: name.value, patterns: body.patterns || pats.value, tags: tags.value() });
    if (action === 'merge') body.target = select.value;
    const r = await api('/submissions/' + s.id, body);
    busy(false);
    if (!r.ok) {
      haptic('error');
      err.textContent = r.error;
      if (r.status === 409) preview(picked ? true : undefined);
      return;
    }
    haptic('success');
    toast(r.message);
    render();
  };
  const chosen = () => submitted.filter((x) => picked.has(x));
  // Ô tích từng dòng gửi lên, kèm trạng thái theo lần xem trước gần nhất (p null: chưa chọn dòng nào).
  const picker = (p) => {
    if (submitted.length < 2) return null;
    const added = new Set(p ? p.added : []);
    const skipped = new Map((p ? p.skipped.concat(p.removed) : []).map((x) => [x.pattern, x.by]));
    const status = (x) => {
      if (!picked.has(x)) return h('span', { class: 'why' }, 'không gộp');
      if (added.has(x)) return h('span', { class: 'why new' }, 'thêm mới');
      if (skipped.has(x)) return h('span', { class: 'why' }, skipped.get(x) ? 'nằm trong ' + skipped.get(x) : 'đã có');
      return null;
    };
    const setAll = (on) => { picked = new Set(on ? submitted : []); preview(true); };
    return h('div', {},
      h('div', { class: 'sec' }, 'Chọn dòng muốn gộp (' + picked.size + '/' + submitted.length + ')'),
      h('div', { class: 'hint' }, 'Dòng không chọn sẽ bị bỏ: gộp xong bản gửi vẫn bị xoá khỏi hàng chờ.'),
      h('div', { class: 'row' },
        h('button', { onclick: () => setAll(true) }, 'Chọn hết'),
        h('button', { onclick: () => setAll(false) }, 'Bỏ hết')),
      h('div', { class: 'picks' }, submitted.map((x) => h('label', { class: 'item pick' },
        h('input', { type: 'checkbox', checked: picked.has(x), onchange: (e) => {
          if (e.target.checked) picked.add(x); else picked.delete(x);
          preview(true);
        } }),
        h('div', { class: 'grow ln' }, x, len(x), status(x))))));
  };
  // fromPicker: xem trước lại với các dòng đang chọn; không thì xem trước mọi dòng trong ô và chọn hết.
  const preview = async (fromPicker) => {
    if (fromPicker !== true) picked = null;
    err.textContent = '';
    if (picked && !picked.size) {
      pv.replaceChildren(h('div', { class: 'pv' }, picker(null),
        h('div', { class: 'warn' }, 'Chưa chọn dòng nào để gộp.'),
        h('div', { class: 'row' }, h('button', { onclick: clearPreview }, 'Huỷ'))));
      return;
    }
    busy(true);
    const p = await api('/submissions/' + s.id + '/preview', { target: select.value, patterns: picked ? chosen() : pats.value });
    busy(false);
    if (!p.ok) { haptic('error'); err.textContent = p.error; clearPreview(); return; }
    if (!picked) { submitted = p.submitted; picked = new Set(submitted); }
    const sel = chosen();
    pv.replaceChildren(previewBox(p, (b) => { b.disabled = true; act('merge', { version: p.target.version, patterns: sel }); }, clearPreview,
      { picker: picker(p), confirm: sel.length < submitted.length ? 'Gộp ' + sel.length + ' dòng vào #' : null }));
    if (fromPicker !== true) pv.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };
  const btn = (text, cls, onclick) => { const b = h('button', { class: cls, onclick }, text); buttons.push(b); return b; };
  card.append(...[
    h('h2', {}, s.name, h('span', { class: 'tag' }, s.countryCode)),
    h('div', { class: 'hint' }, '#' + s.id + ' · ' + s.counts + ' · gửi ngày ' + s.createdOn),
    h('div', { class: 'hint' },
      s.verified ? h('span', { class: 'badge' }, '✓ Máy đã xác thực') : 'Chưa xác thực máy',
      s.scanCount ? ' · ' + s.scanCount + ' dãy từ ảnh chụp' : ''),
    analysisBox(s),
    s.numberCount > maxNumbers ? h('div', { class: 'warn' }, 'Vượt giới hạn ' + fmt(maxNumbers) + ' số: bớt dãy trước khi duyệt.') : null,
    h('label', {}, 'Tên danh sách'), name,
    h('label', {}, 'Tag (gộp thì thêm tag này vào danh sách đích)'), tags.el,
    h('label', {}, 'Dãy số (mỗi dòng một dãy, sửa được trước khi duyệt)'), pats,
    h('div', { class: 'row' }, btn('Duyệt', 'primary', () => act('approve')), btn('Từ chối', 'danger', () => act('reject'))),
    select ? h('div', { class: 'row' }, select, btn('Xem trước khi gộp', '', () => preview())) : null,
    pv,
    err,
  ].filter(Boolean));
  return card;
}

async function renderRepeats() {
  const d = await api('/repeats' + (repeatSub ? '?sub=' + encodeURIComponent(repeatSub) : ''));
  if (!d.ok) return fail(d.error);
  if (repeatSub && !d.focus) toast('Bản gửi #' + repeatSub + ' đã được xử lý.');
  repeatSub = null;
  const f = d.focus;
  const err = h('div', { class: 'err' });
  const pv = h('div', {});
  const clearPreview = () => pv.replaceChildren();
  const count = h('div', { class: 'hint' });
  // Mỗi dòng chọn được: { box, countryCode, patterns() }.
  const rows = [];
  const chosen = () => rows.filter((x) => x.box.checked);
  function updateCount() {
    const n = chosen().reduce((sum, x) => sum + x.patterns().length, 0);
    count.textContent = n ? 'Đã chọn ' + n + ' dòng để thêm' : 'Chưa chọn dòng nào';
  }
  const checkbox = (on) => h('input', { type: 'checkbox', checked: on, onchange: () => { clearPreview(); updateCount(); } });
  const where = (l) => (l.by ? 'nằm trong ' + l.by + ' của #' + l.id + ' ' + l.name : 'đã có trong #' + l.id + ' ' + l.name);
  // mine: đang xét một bản gửi, nên "người khác" không tính chính nó.
  const prior = (i, mine) => {
    if (!i.others) return mine ? 'Chưa ai gửi trước đó' : '';
    const exact = i.exact && i.exact < i.others ? ' (' + i.exact + ' gửi y hệt)' : '';
    return i.others + (mine ? ' người khác đã gửi' : ' người gửi') + exact + ' · lần cuối ' + i.lastOn;
  };

  function rangeRow(r, countryCode, on, mine) {
    const box = checkbox(on);
    const inList = r.members.filter((m) => m.inLists.length).length;
    const own = r.members.filter((m) => m.mine).length;
    const parts = [r.members.length + ' số cùng đầu'];
    if (mine && own) parts.push(own + ' trong bản gửi này');
    if (inList) parts.push(inList + ' đã có trong danh sách');
    if (r.people) parts.push(r.people + (mine ? ' người khác đã gửi' : ' người gửi'));
    // Chọn thêm cả dãy hay chỉ các số lẻ chưa có.
    let whole = true;
    const title = h('div', { class: 'pat' });
    const sub = h('div', { class: 'hint' });
    const swap = h('button', { type: 'button', class: 'link' });
    const paint = () => {
      title.replaceChildren(whole ? r.pattern : r.newNumbers.length + ' số lẻ', whole ? len(r.pattern) : '');
      sub.textContent = whole ? 'Thêm cả dãy: ' + fmt(r.numberCount) + ' số' : 'Chỉ thêm các số chưa có, không thêm dãy ' + r.pattern;
      swap.textContent = whole ? 'Chỉ thêm ' + r.newNumbers.length + ' số lẻ' : 'Thêm cả dãy ' + r.pattern;
    };
    swap.addEventListener('click', (e) => { e.preventDefault(); whole = !whole; paint(); clearPreview(); updateCount(); });
    paint();
    rows.push({ box, countryCode, patterns: () => (whole ? [r.pattern] : r.newNumbers) });
    return h('label', { class: 'item top' }, box,
      h('div', { class: 'grow' }, title, sub,
        h('div', { class: 'hint' }, 'Vì ' + parts.join(' · ')),
        r.newNumbers.length ? swap : null,
        h('details', {}, h('summary', {}, 'Xem ' + r.members.length + ' số cùng đầu'),
          h('div', { class: 'full' }, r.members.map((m) => h('div', { class: 'ln' }, m.number,
            m.mine && mine ? h('span', { class: 'tag new' }, 'bản gửi này') : null,
            m.others ? h('span', { class: 'tag' }, m.others + ' người gửi') : null,
            m.inLists.map((l) => h('span', { class: 'tag has' }, '#' + l.id + (l.by ? ' trong ' + l.by : '')))))))));
  }
  function singleRow(i, countryCode, on, mine) {
    const box = checkbox(on);
    rows.push({ box, countryCode, patterns: () => [i.pattern] });
    const note = prior(i, mine);
    return h('label', { class: 'item' }, box,
      h('div', { class: 'grow' }, h('div', { class: 'pat' }, i.pattern, len(i.pattern)),
        note ? h('div', { class: 'hint' }, note) : null));
  }

  const cards = [];
  const shownRanges = new Set();
  const shownItems = new Set();
  if (f) {
    const fresh = f.items.filter((i) => i.status === 'new');
    const known = f.items.filter((i) => i.status !== 'new');
    const singles = fresh.filter((i) => !i.range);
    const stat = (n, text, cls) => h('div', { class: 'stat' + (cls ? ' ' + cls : '') }, h('b', {}, fmt(n)), h('span', {}, text));
    const verdict = !fresh.length ? 'Mọi dòng đã có trong danh sách, không cần thêm gì.'
      : 'Gợi ý: thêm ' + [f.ranges.length ? f.ranges.length + ' dãy' : null, singles.length ? singles.length + ' dòng lẻ' : null].filter(Boolean).join(' và ') + '.';
    cards.push(h('div', { class: 'card' },
      h('div', { class: 'hint' }, 'Bản gửi #' + f.id + ' · ' + f.countryCode),
      h('h2', {}, f.name),
      h('div', { class: 'stats' }, stat(fresh.length, 'chưa có ở đâu', fresh.length ? 'new' : ''), stat(known.length, 'đã có trong danh sách'),
        stat(f.items.filter((i) => i.others).length, 'đã có người gửi')),
      h('div', { style: 'margin-top:12px' }, verdict)));
    f.ranges.forEach((r) => shownRanges.add(r.pattern));
    f.items.forEach((i) => shownItems.add(i.pattern));
    const body = [];
    if (f.ranges.length) body.push(h('div', { class: 'group' }, 'Nên thêm cả dãy'), f.ranges.map((r) => rangeRow(r, f.countryCode, true, true)));
    if (singles.length) body.push(h('div', { class: 'group' }, 'Thêm mới'), singles.map((i) => singleRow(i, f.countryCode, true, true)));
    if (known.length) body.push(h('details', { class: 'fold' },
      h('summary', {}, 'Đã có trong danh sách (' + known.length + ')'),
      h('div', { class: 'full' }, known.map((i) => h('div', { class: 'ln' }, i.pattern, len(i.pattern),
        h('span', { class: 'why' }, i.inLists.map(where).join('; ') + (i.others ? ' · ' + i.others + ' người khác đã gửi' : '')))))));
    if (body.length) cards.push(h('div', { class: 'card list' }, body));
  }

  let hidden = 0;
  for (const c of d.overview) {
    const ranges = c.ranges.filter((r) => !shownRanges.has(r.pattern));
    const singles = c.singles.filter((i) => !shownItems.has(i.pattern));
    hidden += c.covered + c.quiet;
    if (!ranges.length && !singles.length) continue;
    const body = [];
    if (ranges.length) body.push(h('div', { class: 'group' }, (f ? 'Từ các bản gửi khác · ' : '') + c.countryCode + ' · nên thêm cả dãy'), ranges.map((r) => rangeRow(r, c.countryCode, false, false)));
    if (singles.length) body.push(h('div', { class: 'group' }, (f ? 'Từ các bản gửi khác · ' : '') + c.countryCode + ' · từ 2 người gửi'), singles.map((i) => singleRow(i, c.countryCode, false, false)));
    cards.push(h('div', { class: 'card list' }, body));
  }
  if (!cards.length) {
    return view.replaceChildren(h('div', { class: 'empty' }, 'Không có gì cần thêm: chưa có dãy gợi ý hay số nào được từ 2 người gửi mà chưa nằm trong danh sách.'));
  }

  // Danh sách đích mặc định: nơi đã chứa nhiều số cùng đầu nhất, không thì danh sách cùng nước.
  const select = h('select', { 'aria-label': 'Thêm vào danh sách', onchange: clearPreview }, d.lists.map((l) =>
    h('option', { value: l.id }, '#' + l.id + ' ' + l.name + ' · ' + l.countryCode + ' (' + l.patternCount + ' dãy, v' + l.version + ')')));
  if (f) {
    const tally = new Map();
    for (const r of f.ranges) for (const l of r.lists) tally.set(l.id, (tally.get(l.id) || 0) + l.count);
    for (const i of f.items) for (const l of i.inLists) tally.set(l.id, (tally.get(l.id) || 0) + 1);
    const best = [...tally].sort((a, b) => b[1] - a[1])[0];
    const same = d.lists.find((l) => l.countryCode === f.countryCode);
    if (best) select.value = best[0]; else if (same) select.value = same.id;
  }
  const btn = h('button', { class: 'primary' }, 'Xem trước khi thêm');
  const body = () => {
    const sel = chosen();
    const countries = [...new Set(sel.map((x) => x.countryCode))];
    return { patterns: [...new Set(sel.flatMap((x) => x.patterns()))], countryCode: countries.length === 1 ? countries[0] : undefined, countries };
  };
  btn.addEventListener('click', async () => {
    err.textContent = '';
    const b = body();
    if (!b.patterns.length) { err.textContent = 'Chọn ít nhất một dòng.'; return; }
    if (b.countries.length > 1) { err.textContent = 'Các dòng đã chọn thuộc nhiều nước, mỗi lần chỉ thêm vào danh sách của một nước.'; return; }
    if (!select.value) { err.textContent = 'Chưa có danh sách nào để thêm vào.'; return; }
    btn.disabled = true;
    const p = await api('/lists/' + encodeURIComponent(select.value) + '/preview-add', b);
    btn.disabled = false;
    if (!p.ok) { haptic('error'); err.textContent = p.error; clearPreview(); return; }
    pv.replaceChildren(previewBox(p, async (ok) => {
      ok.disabled = true;
      const r = await api('/lists/' + encodeURIComponent(p.target.id) + '/add', Object.assign({ version: p.target.version }, b));
      ok.disabled = false;
      if (!r.ok) { haptic('error'); err.textContent = r.error; if (r.status === 409) btn.click(); return; }
      haptic('success');
      toast(r.message);
      render();
    }, clearPreview, {
      title: 'Xem trước: thêm vào #', confirm: 'Thêm vào #', after: 'Sau khi thêm: ',
      unchanged: 'Danh sách không đổi: mọi dòng đã chọn đã có trong danh sách.', full: 'Toàn bộ danh sách sau khi thêm (',
    }));
    pv.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
  updateCount();
  view.replaceChildren(...cards,
    h('div', { class: 'card' }, count,
      h('label', {}, 'Thêm các dòng đã chọn vào danh sách'), select,
      h('div', { class: 'row' }, btn), pv, err,
      hidden ? h('div', { class: 'hint', style: 'margin-top:14px' }, 'Đã ẩn ' + fmt(hidden) + ' dòng: đã có trong danh sách, hoặc mới một người gửi và không cùng đầu với số nào khác.') : null));
}

async function renderLists() {
  const d = await api('/lists');
  if (!d.ok) return fail(d.error);
  if (!d.lists.length) return view.replaceChildren(h('div', { class: 'empty' }, 'Chưa có danh sách nào.'));
  view.replaceChildren(h('div', { class: 'card list' }, d.lists.map((l) =>
    h('div', { class: 'item', onclick: () => { openList = l.id; render(); window.scrollTo(0, 0); } },
      h('div', { class: 'grow' },
        h('b', {}, l.name, ...tagChips(l.tags), l.hidden ? h('span', { class: 'tag' }, 'ẩn') : null, l.numberCount > d.maxNumbers ? h('span', { class: 'tag' }, 'vượt giới hạn') : null),
        h('div', { class: 'hint' }, '#' + l.id + ' · ' + l.countryCode + ' · ' + l.patternCount + ' dãy · ' + fmt(l.numberCount) + ' số · ' + fmt(l.userCount) + ' lượt tải · v' + l.version)),
      h('span', { class: 'hint' }, '›')))));
}

async function renderList(id) {
  const d = await api('/lists/' + encodeURIComponent(id));
  if (!d.ok) { openList = null; toast(d.error); return renderLists(); }
  const l = d.list;
  const name = h('input', { type: 'text', maxlength: 80, value: l.name });
  const pats = h('textarea', { rows: Math.min(18, l.patternCount + 2) });
  pats.value = l.patterns.join('\n');
  const hidden = h('input', { type: 'checkbox', checked: l.hidden });
  const tags = tagPicker(l.tags);
  const sources = h('textarea', { rows: 3 });
  sources.style.minHeight = '70px';
  sources.value = (l.sources || []).map((x) => x.title + ' | ' + x.url).join('\n');
  const st = d.stats || {};
  const err = h('div', { class: 'err' });
  const save = async (action) => {
    if (action === 'delete' && !(await confirmBox('Xoá hẳn danh sách “' + l.name + '”?'))) return;
    err.textContent = '';
    const r = await api('/lists/' + encodeURIComponent(l.id), { action, name: name.value, patterns: pats.value, hidden: hidden.checked, tags: tags.value(), sources: sources.value });
    if (!r.ok) { haptic('error'); err.textContent = r.error; return; }
    haptic('success');
    toast(r.message);
    openList = null; // Lưu hay xoá xong đều về màn danh sách.
    render();
    window.scrollTo(0, 0);
  };
  view.replaceChildren(h('div', { class: 'card' },
    h('h1', {}, l.name, h('span', { class: 'tag' }, l.countryCode)),
    h('div', { class: 'hint' }, '#' + l.id + ' · phiên bản ' + l.version + ' · ' + l.patternCount + ' dãy · ' + fmt(l.numberCount) + ' số · ' + fmt(l.userCount) + ' lượt tải · cập nhật ' + l.updatedAt.slice(0, 10)),
    h('div', { class: 'hint' }, 'Xác minh: ' + fmt(st.reporters || 0) + ' người báo · ' + fmt(st.verified || 0) + ' máy đã xác thực · ' + fmt(st.scans || 0) + ' máy gửi từ ảnh chụp'),
    h('label', {}, 'Tên danh sách'), name,
    h('label', {}, 'Tag'), tags.el,
    h('label', {}, 'Nguồn trên internet (mỗi dòng "tiêu đề | https://…" hoặc chỉ đường dẫn)'), sources,
    h('label', {}, 'Dãy số (đổi dãy thì phiên bản tăng 1, app sẽ thấy bản mới)'), pats,
    h('label', { class: 'check' }, hidden, 'Ẩn khỏi app'),
    h('div', { class: 'row' }, h('button', { class: 'primary', onclick: () => save('save') }, 'Lưu'), h('button', { class: 'danger', onclick: () => save('delete') }, 'Xoá')),
    err));
}

document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => {
  tab = b.dataset.tab; openList = null; render(); window.scrollTo(0, 0);
}));
if (tg) tg.BackButton.onClick(() => { openList = null; render(); });
render();
})();
`;

export function miniAppPage() {
  return `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex">
<title>Quản trị Chanso</title>
<script src="https://telegram.org/js/telegram-web-app.js"></script>
<style>${CSS}</style>
<script>window.CHANSO_TAGS = ${JSON.stringify(TAGS)};</script>
</head>
<body>
<nav class="tabs"><div class="seg"><button data-tab="queue">Hàng chờ <span id="qn"></span></button><button data-tab="repeats">Gợi ý</button><button data-tab="lists">Danh sách</button></div></nav>
<main id="view"><div class="empty">Đang tải…</div></main>
<div id="toast" role="status"></div>
<script>${SCRIPT}</script>
</body>
</html>`;
}
