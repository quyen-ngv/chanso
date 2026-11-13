import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { openDb } from '../src/db.js';
import { seedIfEmpty } from '../src/seed.js';
import { createApp } from '../src/app.js';
import { createTelegram, verifyInitData, parseAdminIds } from '../src/telegram.js';

const TOKEN = '123456:TEST-token';
const ADMIN = 1111;
const quiet = { info() {}, warn() {} };

function signInitData(user, token = TOKEN, authDate = Math.floor(Date.now() / 1000)) {
  const p = new URLSearchParams({ auth_date: String(authDate), query_id: 'AAE', user: JSON.stringify(user) });
  const dcs = [...p.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${k}=${v}`).join('\n');
  const secret = createHmac('sha256', 'WebAppData').update(token).digest();
  p.set('hash', createHmac('sha256', secret).update(dcs).digest('hex'));
  return p.toString();
}

function setup() {
  const store = openDb(':memory:');
  seedIfEmpty(store, () => {});
  const calls = [];
  let nextId = 100;
  const call = async (method, params) => {
    calls.push({ method, params });
    return method === 'sendMessage' ? { message_id: nextId++ } : true;
  };
  const telegram = createTelegram(store, {
    token: TOKEN, adminIds: [ADMIN], publicUrl: 'https://t.example/', call, log: quiet, downloadDelayMs: 60_000,
  });
  const app = createApp(store, { adminPin: '20261107', sessionSecret: 's', secureCookie: false, telegram });
  return { store, app, telegram, calls };
}

const hook = (app, telegram, update, secret = telegram.webhookSecret) =>
  app.request('/telegram/webhook', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-telegram-bot-api-secret-token': secret },
    body: JSON.stringify(update),
  });

const submit = (app, body) =>
  app.request('/api/v1/submissions', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

test('initData: đúng chữ ký thì nhận, sai/hết hạn thì không', () => {
  const user = { id: ADMIN, first_name: 'Đạt' };
  assert.equal(verifyInitData(signInitData(user), TOKEN).id, ADMIN);
  assert.equal(verifyInitData(signInitData(user, 'khac:token'), TOKEN), null);
  assert.equal(verifyInitData(signInitData(user, TOKEN, Math.floor(Date.now() / 1000) - 3 * 86400), TOKEN), null);
  assert.equal(verifyInitData(signInitData(user).replace('auth_date=', 'auth_date=1'), TOKEN), null);
  assert.equal(verifyInitData('', TOKEN), null);
  assert.deepEqual(parseAdminIds(' 1111, 2222 x'), [1111, 2222]);
});

test('bản gửi mới báo Telegram kèm nút; bấm Duyệt thì tạo danh sách và sửa tin thành Đã duyệt', async () => {
  const { app, store, telegram, calls } = setup();
  const r = await submit(app, { name: 'Telesale <b>HN</b>', countryCode: 'VN', patterns: ['0241 889 xxxx'] });
  assert.equal(r.status, 202);
  await telegram.idle();
  const sent = calls.find((c) => c.method === 'sendMessage');
  assert.equal(sent.params.chat_id, ADMIN);
  assert.match(sent.params.text, /Telesale &lt;b&gt;HN&lt;\/b&gt;/); // tên người dùng gửi được thoát HTML
  assert.match(sent.params.text, /0241889xxxx/);
  assert.match(sent.params.text, /\n1 dãy · 10\.000 số · gửi ngày/);
  const [sub] = store.pendingSubmissions();
  assert.deepEqual(sent.params.reply_markup.inline_keyboard[0].map((b) => b.callback_data), [`ok:${sub.id}`, `no:${sub.id}`, `later:${sub.id}`]);
  assert.equal(sent.params.reply_markup.inline_keyboard[1][0].web_app.url, `https://t.example/tg?sub=${sub.id}`);

  // Gửi trùng thì không báo lần nữa.
  calls.length = 0;
  await submit(app, { name: 'Lại', countryCode: 'VN', patterns: ['0241889xxxx'] });
  await telegram.idle();
  assert.equal(calls.length, 0);

  // Người lạ bấm nút: không có quyền.
  const q = (from, data) => ({ callback_query: { id: 'q1', from, data, message: { chat: { id: ADMIN }, message_id: 100 } } });
  await hook(app, telegram, q({ id: 9999, first_name: 'X' }, `ok:${sub.id}`));
  assert.equal(store.countPending(), 1);

  // Để sau: còn trong hàng chờ, tin đổi trạng thái, bỏ nút Để sau.
  calls.length = 0;
  await hook(app, telegram, q({ id: ADMIN, first_name: 'Đạt' }, `later:${sub.id}`));
  await telegram.idle();
  let edit = calls.find((c) => c.method === 'editMessageText');
  assert.match(edit.params.text, /Để sau/);
  assert.equal(edit.params.reply_markup.inline_keyboard[0].length, 2);
  assert.equal(store.countPending(), 1);

  calls.length = 0;
  await hook(app, telegram, q({ id: ADMIN, first_name: 'Đạt' }, `ok:${sub.id}`));
  await telegram.idle();
  assert.equal(store.countPending(), 0);
  edit = calls.find((c) => c.method === 'editMessageText');
  assert.match(edit.params.text, /Đã duyệt<\/b> thành danh sách #\d+ “Telesale &lt;b&gt;HN&lt;\/b&gt;” · Đạt/);
  const lists = await (await app.request('/api/v1/lists?country=VN')).json();
  assert.ok(lists.some((l) => l.name === 'Telesale <b>HN</b>'));

  // Bấm lại nút cũ: báo đã xử lý, bỏ nút.
  calls.length = 0;
  await hook(app, telegram, q({ id: ADMIN, first_name: 'Đạt' }, `no:${sub.id}`));
  assert.ok(calls.some((c) => c.method === 'editMessageReplyMarkup'));
});

test('đếm số lẻ riêng với dãy có x', async () => {
  const { describeCounts } = await import('../src/patterns.js');
  assert.equal(describeCounts(['0965658574']), '1 số');
  assert.equal(describeCounts(['0241889xxxx', '0242889xxxx']), '2 dãy · 20.000 số');
  assert.equal(describeCounts(['0241889xxxx', '0965658574', '0965658575']), '1 dãy + 2 số · tổng 10.002 số');
});

test('webhook sai mã bí mật bị chặn; /start từ người lạ trả về ID', async () => {
  const { app, telegram, calls } = setup();
  assert.equal((await hook(app, telegram, {}, 'sai')).status, 403);
  await hook(app, telegram, { message: { chat: { id: 5, type: 'private' }, from: { id: 5 }, text: '/start' } });
  assert.match(calls.at(-1).params.text, /ID Telegram của bạn: <code>5<\/code>/);
});

test('duyệt trên trang web cũng sửa tin Telegram; từ chối thì Đã từ chối', async () => {
  const { app, store, telegram, calls } = setup();
  await submit(app, { name: 'Rác', countryCode: 'VN', patterns: ['0999999xxx'] });
  await telegram.idle();
  const [sub] = store.pendingSubmissions();
  const init = signInitData({ id: ADMIN, first_name: 'Đạt' });
  const res = await app.request(`/tg/api/submissions/${sub.id}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-telegram-init-data': init },
    body: JSON.stringify({ action: 'reject' }),
  });
  assert.equal(res.status, 200);
  await telegram.idle();
  assert.match(calls.find((c) => c.method === 'editMessageText').params.text, /Đã từ chối/);
  assert.equal(store.tgMessages(sub.id).length, 0);
});

test('Mini App: cần initData của người quản trị; sửa và gộp được', async () => {
  const { app, store } = setup();
  assert.equal((await app.request('/tg/api/queue')).status, 401);
  const stranger = signInitData({ id: 42, first_name: 'X' });
  assert.equal((await app.request('/tg/api/queue', { headers: { 'x-telegram-init-data': stranger } })).status, 403);

  const init = signInitData({ id: ADMIN, first_name: 'Đạt' });
  const post = (path, body) =>
    app.request('/tg/api' + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-telegram-init-data': init },
      body: JSON.stringify(body),
    });
  store.addSubmission({ name: 'Gộp', countryCode: 'VN', patterns: ['024712xxxxx'] });
  const q = await (await app.request('/tg/api/queue', { headers: { 'x-telegram-init-data': init } })).json();
  assert.equal(q.submissions.length, 1);
  assert.equal(q.submissions[0].numberCount, 100000);
  let r = await post(`/submissions/${q.submissions[0].id}`, { action: 'merge', target: '1', patterns: '024712xxxxx\n0241234xxxx' });
  assert.equal(r.status, 200);
  assert.equal(store.getList('1').version, 2);
  r = await post('/lists/1', { action: 'save', name: 'Đổi tên', patterns: store.getList('1').patterns.join('\n'), hidden: false });
  assert.equal((await r.json()).message, 'Đã lưu (dãy số không đổi).');
  r = await post('/lists/1', { action: 'save', name: 'Đổi tên', patterns: 'abc' });
  assert.equal(r.status, 422);

  // Trang Mini App cho Telegram Web nhúng.
  for (const path of ['/tg', '/tg/', '/tg?sub=3']) assert.equal((await app.request(path)).status, 200);
  const page = await app.request('/tg?sub=3');
  assert.match(await page.clone().text(), /telegram-web-app\.js/);
  assert.equal(page.headers.get('x-frame-options'), null);
  assert.match(page.headers.get('content-security-policy'), /frame-ancestors/);
  assert.equal((await app.request('/admin/login')).headers.get('x-frame-options'), 'SAMEORIGIN');
});

test('lượt tải gom lại thành một tin', async () => {
  const { app, telegram, calls } = setup();
  await app.request('/api/v1/lists/1');
  await app.request('/api/v1/lists/1');
  await app.request('/api/v1/lists/1?preview=1'); // xem trước không tính
  await app.request('/api/v1/lists/2');
  assert.equal(calls.length, 0);
  await telegram.flushDownloads();
  assert.equal(calls.length, 1);
  assert.match(calls[0].params.text, /\(#1\): \+2 lượt/);
  assert.match(calls[0].params.text, /\(#2\): \+1 lượt/);
});

test('gom dãy: bỏ dòng nằm trọn trong dãy khác, giữ dãy chồng một phần', async () => {
  const { compactPatterns, covers } = await import('../src/patterns.js');
  assert.ok(covers('0273889xxxx', '02738891234'));
  assert.ok(covers('02xx889xxxx', '0273889xxxx'));
  assert.ok(!covers('0273889xxxx', '0273889xxxx'));
  assert.ok(!covers('0273889xxxx', '027388912345')); // khác độ dài
  assert.ok(!covers('027x889xxxx', '02x3889xxxx')); // chỉ chồng một phần
  const r = compactPatterns(['02738891234', '0273889xxxx', '02xx889xxxx', '027x889xxxx', '02x3889xxxx', '0912345678']);
  assert.deepEqual(r.kept, ['02xx889xxxx', '0912345678']);
  assert.deepEqual(r.dropped, [
    { pattern: '02738891234', by: '02xx889xxxx' },
    { pattern: '0273889xxxx', by: '02xx889xxxx' },
    { pattern: '027x889xxxx', by: '02xx889xxxx' },
    { pattern: '02x3889xxxx', by: '02xx889xxxx' },
  ]);
  assert.deepEqual(compactPatterns(['027x889xxxx', '02x3889xxxx']).kept, ['027x889xxxx', '02x3889xxxx']);
});

test('Mini App: xem trước khi gộp, gộp bỏ dòng trùng, danh sách đổi giữa chừng thì báo 409', async () => {
  const { app, store, telegram, calls } = setup();
  const init = signInitData({ id: ADMIN, first_name: 'Đạt' });
  const post = async (path, body) => {
    const res = await app.request('/tg/api' + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-telegram-init-data': init },
      body: JSON.stringify(body),
    });
    return { status: res.status, body: await res.json() };
  };
  const list = store.createList({ name: 'Dãy 889', countryCode: 'VN', patterns: ['0273889xxxx', '0912345678'] });
  const subId = store.addSubmission({
    name: 'Mới', countryCode: 'VN', patterns: ['02738891234', '0912345678', '0283889xxxx', '0283889xxxx'],
  });
  telegram.events.submissionAdded(store.getSubmission(subId));
  await telegram.idle();

  // Xem trước không ghi gì.
  let r = await post(`/submissions/${subId}/preview`, { target: list.id });
  assert.equal(r.status, 200);
  const p = r.body;
  assert.deepEqual(p.added, ['0283889xxxx']);
  assert.deepEqual(p.removed, []);
  assert.deepEqual(p.skipped, [
    { pattern: '02738891234', by: '0273889xxxx' },
    { pattern: '0912345678', by: null },
  ]);
  assert.deepEqual(p.after.patterns, ['0273889xxxx', '0283889xxxx', '0912345678']);
  assert.equal(p.after.numberCount, 20_001);
  assert.equal(p.after.version, list.version + 1);
  assert.equal(p.target.version, list.version);
  assert.equal(store.getList(list.id).version, list.version);
  assert.ok(store.getSubmission(subId));

  // Sửa dãy trong ô trước khi xem trước: dãy rộng hơn thì bỏ dòng cũ của danh sách.
  r = await post(`/submissions/${subId}/preview`, { target: list.id, patterns: '02xx889xxxx' });
  assert.deepEqual(r.body.removed, [{ pattern: '0273889xxxx', by: '02xx889xxxx' }]);
  assert.deepEqual(r.body.after.patterns, ['02xx889xxxx', '0912345678']);

  // Danh sách bị sửa sau khi xem trước: không gộp, yêu cầu xem trước lại.
  store.updateList(list.id, { patterns: ['0273889xxxx', '0912345678', '0999999999'] });
  r = await post(`/submissions/${subId}`, { action: 'merge', target: list.id, version: p.target.version });
  assert.equal(r.status, 409);
  assert.ok(store.getSubmission(subId));

  // Gộp theo phiên bản mới.
  const v = store.getList(list.id).version;
  r = await post(`/submissions/${subId}`, { action: 'merge', target: list.id, version: v });
  assert.equal(r.status, 200);
  assert.equal(r.body.message, 'Đã gộp vào “Dãy 889”: thêm 1 dãy, bỏ 1 dòng đã có và 1 dòng nằm trong dãy khác, phiên bản 3.');
  assert.deepEqual(store.getList(list.id).patterns, ['0273889xxxx', '0283889xxxx', '0912345678', '0999999999']);
  assert.equal(store.getSubmission(subId), null);
  await telegram.idle();
  assert.ok(calls.some((c) => /thêm 1 dãy, bỏ 2 dòng trùng/.test(c.params.text ?? '')));

  // Duyệt và lưu cũng bỏ dòng nằm trong dãy khác.
  const sub2 = store.addSubmission({ name: 'Duyệt', countryCode: 'VN', patterns: ['0241234xxxx', '02412345678'] });
  r = await post(`/submissions/${sub2}`, { action: 'approve' });
  assert.match(r.body.message, /bỏ 1 dòng nằm trong dãy khác/);
  const approved = store.getList(String(r.body.listId));
  assert.deepEqual(approved.patterns, ['0241234xxxx']);
  r = await post(`/lists/${approved.id}`, { action: 'save', name: 'Duyệt', patterns: '0241234xxxx\n02412340000' });
  assert.equal(r.body.message, 'Đã lưu (dãy số không đổi), bỏ 1 dòng nằm trong dãy khác.');
});

test('số trùng: đếm mỗi bản gửi một người, tính cả số trong dãy và dãy trong dãy', async () => {
  const { app, store, telegram, calls } = setup();
  const { repeatStats } = await import('../src/repeats.js');
  const vp = store.createList({ name: 'Có sẵn', countryCode: 'VN', patterns: ['0262889xxxx'] });
  const add = (patterns, countryCode = 'VN') => store.addSubmission({ name: 'x', countryCode, patterns });
  add(['02738890677']); // số lẻ
  add(['0273889xxxx']); // dãy chứa số đó
  add(['02xx889xxxx']); // dãy chứa dãy kia
  add(['02628890848']); // nằm trong 02xx889xxxx và danh sách Có sẵn
  add(['027x889xxxx', '0999999999']); // 027x889xxxx nằm trong 02xx889xxxx; 0999999999 chỉ 1 người
  add(['02738890677'], 'US'); // khác nước, không tính chung

  const byPattern = Object.fromEntries(repeatStats(store, { countryCode: 'VN' }).map((r) => [r.pattern, r]));
  assert.equal(byPattern['02xx889xxxx'].people, 5); // chứa mọi dòng 889 ở trên
  assert.equal(byPattern['0273889xxxx'].people, 4); // 02738890677 ở trong, nằm trong 02xx889xxxx và 027x889xxxx
  assert.equal(byPattern['02738890677'].people, 4);
  assert.equal(byPattern['02628890848'].people, 2);
  assert.deepEqual(byPattern['02628890848'].inLists, [{ id: vp.id, name: 'Có sẵn' }]);
  assert.equal(byPattern['0999999999'], undefined);
  assert.equal(repeatStats(store, { countryCode: 'US' }).length, 0);

  // Tin bản gửi mới kèm đoạn số trùng và nút thêm vào danh sách.
  const id = add(['02748995035', '0274899xxxx', '0912000000']);
  add(['0274899xxxx']);
  telegram.events.submissionAdded(store.getSubmission(id));
  await telegram.idle();
  const msg = calls.find((c) => c.method === 'sendMessage');
  assert.match(msg.params.text, /Đã có người khác gửi/);
  assert.match(msg.params.text, /<code>0274899xxxx<\/code> · 2 người/);
  assert.doesNotMatch(msg.params.text, /<code>0912000000<\/code> · /);
  const buttons = msg.params.reply_markup.inline_keyboard.flat();
  assert.ok(buttons.some((b) => b.web_app?.url === `https://t.example/tg?tab=repeats&sub=${id}`));

  // Mini App: tab Số trùng, xem trước rồi thêm vào danh sách có sẵn; bản gửi vẫn ở hàng chờ.
  const init = signInitData({ id: ADMIN, first_name: 'Đạt' });
  const get = async (path) => (await app.request('/tg/api' + path, { headers: { 'x-telegram-init-data': init } })).json();
  const post = async (path, body) => {
    const res = await app.request('/tg/api' + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-telegram-init-data': init },
      body: JSON.stringify(body),
    });
    return { status: res.status, body: await res.json() };
  };
  const r = await get(`/repeats?sub=${id}`);
  assert.equal(r.focus.id, id);
  // Phân tích bản gửi: 02748995035 và 0274899xxxx được tính cho nhau, một người khác đã gửi dãy; 0912000000 chưa ai gửi.
  const item = Object.fromEntries(r.focus.items.map((x) => [x.pattern, x]));
  assert.equal(item['0274899xxxx'].status, 'new');
  assert.equal(item['0274899xxxx'].others, 1);
  assert.equal(item['0274899xxxx'].exact, 1);
  assert.equal(item['02748995035'].others, 1);
  assert.equal(item['0912000000'].others, 0);
  assert.ok(Array.isArray(r.overview));
  let p = await post(`/lists/${vp.id}/preview-add`, { patterns: ['0274899xxxx', '02748995035', '02628890848'], countryCode: 'VN' });
  assert.deepEqual(p.body.added, ['0274899xxxx']);
  assert.deepEqual(p.body.skipped, [
    { pattern: '02628890848', by: '0262889xxxx' },
    { pattern: '02748995035', by: '0274899xxxx' },
  ]);
  assert.equal(store.getList(vp.id).version, vp.version);
  assert.equal((await post(`/lists/${vp.id}/preview-add`, { patterns: ['0274899xxxx'], countryCode: 'US' })).status, 422);
  p = await post(`/lists/${vp.id}/add`, { patterns: ['0274899xxxx', '02748995035'], countryCode: 'VN', version: vp.version });
  assert.equal(p.status, 200);
  assert.equal(p.body.message, '“Có sẵn”: thêm 1 dãy, bỏ 1 dòng nằm trong dãy khác, phiên bản 2.');
  assert.deepEqual(store.getList(vp.id).patterns, ['0262889xxxx', '0274899xxxx']);
  assert.ok(store.getSubmission(id));
  assert.equal((await post(`/lists/${vp.id}/add`, { patterns: ['0912000000'], version: vp.version })).status, 409);

  // Duyệt xong bản gửi vẫn còn trong thống kê; dòng cũ hơn 365 ngày bị xoá khi có bản gửi mới.
  store.deleteSubmission(id);
  assert.ok(repeatStats(store, { countryCode: 'VN' }).some((x) => x.pattern === '0274899xxxx'));
  store.db.prepare("UPDATE reports SET reported_on = '2020-01-01'").run();
  add(['0333333333']);
  assert.deepEqual(store.reports().map((x) => x.pattern), ['0333333333']);
});

test('Mini App: xem trước gộp trả về các dòng gửi lên; gộp chỉ những dòng đã chọn', async () => {
  const { app, store } = setup();
  const init = signInitData({ id: ADMIN, first_name: 'Đạt' });
  const post = async (path, body) => {
    const res = await app.request('/tg/api' + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-telegram-init-data': init },
      body: JSON.stringify(body),
    });
    return { status: res.status, body: await res.json() };
  };
  const list = store.createList({ name: 'Đích', countryCode: 'VN', patterns: ['0911111111'] });
  const id = store.addSubmission({ name: 'Chọn', countryCode: 'VN', patterns: ['0922222222', '0933333333', '0944444444'] });
  let r = await post(`/submissions/${id}/preview`, { target: list.id, patterns: '0922 222 222\n0933333333\n0944444444' });
  assert.deepEqual(r.body.submitted, ['0922222222', '0933333333', '0944444444']);
  r = await post(`/submissions/${id}/preview`, { target: list.id, patterns: ['0933333333'] });
  assert.deepEqual(r.body.added, ['0933333333']);
  r = await post(`/submissions/${id}`, { action: 'merge', target: list.id, version: list.version, patterns: ['0933333333'] });
  assert.equal(r.status, 200);
  assert.deepEqual(store.getList(list.id).patterns, ['0911111111', '0933333333']);
  assert.equal(store.getSubmission(id), null);
});

test('Mini App: duyệt kèm tag, sửa tag và nguồn web của danh sách', async () => {
  const { app, store } = setup();
  const init = signInitData({ id: ADMIN, first_name: 'Đạt' });
  const post = (path, body) =>
    app.request('/tg/api' + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-telegram-init-data': init },
      body: JSON.stringify(body),
    });
  const get = async (path) => (await app.request('/tg/api' + path, { headers: { 'x-telegram-init-data': init } })).json();
  store.addSubmission({ name: 'Vay', countryCode: 'VN', patterns: ['0281234xxx'], tags: ['loan'], origins: { '0281234xxx': 'scan' } });
  const q = await get('/queue');
  assert.deepEqual(q.submissions[0].tags, ['loan']);
  assert.equal(q.submissions[0].scanCount, 1);
  let r = await (await post(`/submissions/${q.submissions[0].id}`, { action: 'approve', name: 'Vay', patterns: '0281234xxx', tags: ['loan', 'scam'] })).json();
  assert.ok(r.ok);
  const d = await get('/lists/' + r.listId);
  assert.deepEqual(d.list.tags, ['loan', 'scam']);
  assert.equal(d.stats.reporters, 1);
  r = await (await post('/lists/' + r.listId, { action: 'save', name: 'Vay', patterns: '0281234xxx', tags: ['debt'], sources: 'Báo | https://x.vn/a' })).json();
  assert.ok(r.ok);
  const l = (await get('/lists')).lists.find((x) => x.name === 'Vay');
  assert.deepEqual(l.tags, ['debt']);
  assert.equal(store.getList(l.id).sources[0].url, 'https://x.vn/a');
  // Trang có sẵn bộ tag cho script.
  assert.match(await (await app.request('/tg/')).text(), /CHANSO_TAGS = \[\["telesale"/);
});
