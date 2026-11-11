// Trang Mini App quản trị (mở từ bot Telegram). Mọi dữ liệu lấy qua /tg/api kèm initData, không dùng cookie.
// Tên danh sách do người dùng app gửi lên: luôn đưa vào trang bằng textContent, không ghép HTML.
import { TAGS } from './tags.js';

const CSS = `
:root{--bg:var(--tg-theme-secondary-bg-color,#f1f2f5);--card:var(--tg-theme-section-bg-color,var(--tg-theme-bg-color,#fff));
--text:var(--tg-theme-text-color,#1b1f24);--hint:var(--tg-theme-hint-color,#7a828c);--accent:var(--tg-theme-button-color,#2a8bd6);
--accent-text:var(--tg-theme-button-text-color,#fff);--bad:var(--tg-theme-destructive-text-color,#d63a2f);--line:rgba(127,127,127,.22);--ok:#2e9a52}
*{box-sizing:border-box}html,body{margin:0;background:var(--bg);color:var(--text);font:16px/1.45 -apple-system,system-ui,"Segoe UI",Roboto,sans-serif}
.tabs{position:sticky;top:0;z-index:2;display:flex;gap:6px;padding:10px 12px;background:var(--bg)}
.tabs button{flex:1;padding:9px 0;border:0;border-radius:10px;background:var(--card);color:var(--text);font:inherit;font-weight:600}
.tabs button.on{background:var(--accent);color:var(--accent-text)}
main{padding:0 12px 40px;max-width:760px;margin:0 auto}
.card{background:var(--card);border-radius:14px;padding:14px;margin:0 0 12px;transition:box-shadow .3s}
.card.focus{box-shadow:0 0 0 2px var(--accent)}
h2{font-size:17px;margin:0 0 2px;word-break:break-word}h1{font-size:19px;margin:4px 0 10px;word-break:break-word}
.hint{color:var(--hint);font-size:14px}.tag{display:inline-block;font-size:12px;padding:1px 7px;border-radius:99px;border:1px solid var(--line);color:var(--hint);margin-left:6px;vertical-align:2px}
label{display:block;font-size:13px;font-weight:600;color:var(--hint);margin:12px 0 4px}
input[type=text],textarea,select{width:100%;font:inherit;padding:9px 10px;border:1px solid var(--line);border-radius:10px;background:var(--bg);color:var(--text)}
/* iPhone tự phóng to khi chạm vào ô nhập có chữ dưới 16px, nên mọi ô nhập giữ đúng 16px. */
textarea{font:16px/1.45 ui-monospace,Menlo,monospace;min-height:110px;resize:vertical}
.row{display:flex;gap:8px;margin-top:12px;flex-wrap:wrap}.row>*{flex:1}.row select{flex:2;min-width:0}
button{font:inherit;padding:10px 12px;border-radius:10px;border:1px solid var(--line);background:transparent;color:var(--text);font-weight:600}
button.primary{background:var(--accent);border-color:var(--accent);color:var(--accent-text)}
button.danger{color:var(--bad);border-color:var(--bad)}button:disabled{opacity:.5}
.warn{margin-top:10px;padding:8px 10px;border-radius:10px;background:rgba(214,58,47,.12);color:var(--bad);font-size:14px}
.err{margin-top:10px;color:var(--bad);font-size:14px}
.item{display:flex;align-items:center;gap:10px;padding:12px 14px;border-bottom:1px solid var(--line);cursor:pointer}
.item:last-child{border-bottom:0}label.item{margin:0;font-size:inherit;font-weight:400;color:inherit}label.item input{width:20px;height:20px;flex:none}.item .grow{flex:1;min-width:0}.item b{display:block;word-break:break-word}
.list{padding:0}.empty{text-align:center;color:var(--hint);padding:40px 16px}
.check{display:flex;align-items:center;gap:8px;margin-top:12px;font-weight:600}
.chips{display:flex;flex-wrap:wrap;gap:6px}.chip{padding:6px 10px;border-radius:99px;border:1px solid var(--line);font-weight:500;font-size:14px}
.chip.on{background:var(--accent);border-color:var(--accent);color:var(--accent-text)}
.badge{color:var(--ok);font-weight:600}
h3{font-size:16px;margin:0 0 4px;word-break:break-word}
.pv{margin-top:12px;border:1px solid var(--accent);border-radius:12px;padding:12px}
.sec{font-size:13px;font-weight:600;color:var(--hint);margin:12px 0 2px}
.ln{font:14px/1.55 ui-monospace,Menlo,monospace;word-break:break-all}.ln .why{font:13px/1.4 -apple-system,system-ui,sans-serif;color:var(--hint);margin-left:8px}
.ln .len{color:var(--hint);margin-left:1ch}.ln.del .len{text-decoration:none;display:inline-block}.ln .why.new{color:var(--ok)}.picks{max-height:45vh;overflow:auto;margin-top:8px;border:1px solid var(--line);border-radius:10px}.pick{padding:8px 12px}.ln .tag{font:12px -apple-system,system-ui,sans-serif}.ln.add{color:var(--ok)}.ln.del{color:var(--bad);text-decoration:line-through}.ln.del .why{text-decoration:none;display:inline-block}
details{margin-top:12px}summary{cursor:pointer;font-weight:600;font-size:14px}
.full{margin-top:6px;max-height:50vh;overflow:auto;padding:8px 10px;border-radius:10px;background:var(--bg)}
#toast{position:fixed;left:12px;right:12px;bottom:16px;z-index:5;padding:12px 14px;border-radius:12px;background:#1f2329;color:#fff;font-size:15px;opacity:0;transform:translateY(10px);transition:.25s;pointer-events:none}
#toast.show{opacity:1;transform:none}
`;

const SCRIPT = String.raw`(() => {
const tg = window.Telegram && window.Telegram.WebApp;
const initData = (tg && tg.initData) || '';
if (tg) { tg.ready(); tg.expand(); }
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
  if (!d.repeats.length) return view.replaceChildren(h('div', { class: 'empty' }, 'Chưa có số hoặc dãy nào được từ 2 người gửi.'));
  const focus = d.focus ? new Set(d.focus.patterns) : null;
  const err = h('div', { class: 'err' });
  const pv = h('div', {});
  const clearPreview = () => pv.replaceChildren();
  const count = h('div', { class: 'hint' });
  const rows = d.repeats.map((r) => {
    const box = h('input', { type: 'checkbox', checked: !!(focus && focus.has(r.pattern) && !r.inLists.length), onchange: () => { clearPreview(); updateCount(); } });
    const exact = r.exact > 1 ? ' · ' + r.exact + ' gửi y hệt' : '';
    return { r, box, el: h('label', { class: 'item' }, box,
      h('div', { class: 'grow' },
        h('div', { class: 'ln' }, r.pattern, h('span', { class: 'tag' }, r.countryCode),
          r.inLists.map((l) => h('span', { class: 'tag' }, 'có trong #' + l.id + ' ' + l.name))),
        h('div', { class: 'hint' }, r.people + ' người' + exact + ' · lần cuối ' + r.lastOn))) };
  });
  const chosen = () => rows.filter((x) => x.box.checked).map((x) => x.r);
  function updateCount() { count.textContent = 'Đã chọn ' + chosen().length + ' dòng'; }
  updateCount();
  const select = h('select', { 'aria-label': 'Thêm vào danh sách', onchange: clearPreview }, d.lists.map((l) =>
    h('option', { value: l.id }, '#' + l.id + ' ' + l.name + ' · ' + l.countryCode + ' (' + l.patternCount + ' dãy, v' + l.version + ')')));
  if (d.focus) {
    const same = d.lists.find((l) => l.countryCode === d.focus.countryCode);
    if (same) select.value = same.id;
  }
  const btn = h('button', {}, 'Xem trước khi thêm');
  const body = () => {
    const sel = chosen();
    const countries = [...new Set(sel.map((r) => r.countryCode))];
    return { patterns: sel.map((r) => r.pattern), countryCode: countries.length === 1 ? countries[0] : undefined, countries };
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
  view.replaceChildren(
    h('div', { class: 'card' },
      h('div', { class: 'hint' }, 'Số hoặc dãy có từ 2 người gửi trở lên. Mỗi lần gửi tính là một người; số lẻ nằm trong dãy, hoặc dãy nằm trong dãy, được tính cho nhau.'),
      d.focus ? h('div', { class: 'hint' }, 'Đã chọn sẵn các dòng của bản gửi #' + d.focus.id + ' “' + d.focus.name + '” chưa có trong danh sách nào.') : null),
    h('div', { class: 'card list' }, rows.map((x) => x.el)),
    h('div', { class: 'card' }, count,
      h('label', {}, 'Thêm các dòng đã chọn vào danh sách'),
      h('div', { class: 'row' }, select, btn), pv, err));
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
<nav class="tabs"><button data-tab="queue">Hàng chờ <span id="qn"></span></button><button data-tab="repeats">Số trùng</button><button data-tab="lists">Danh sách</button></nav>
<main id="view"><div class="empty">Đang tải…</div></main>
<div id="toast" role="status"></div>
<script>${SCRIPT}</script>
</body>
</html>`;
}
