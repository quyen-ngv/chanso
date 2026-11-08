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
