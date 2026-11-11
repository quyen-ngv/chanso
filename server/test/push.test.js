import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, verify } from 'node:crypto';
import { openDb } from '../src/db.js';
import { createApp } from '../src/app.js';
import { createPush, REMINDER_OFFSETS, reminderReport } from '../src/push.js';
import { resolveSubmission, editList } from '../src/moderation.js';

const DAY = 86_400_000;
const tok = (n) => String(n).repeat(64).slice(0, 64);

function setup(nowMs = Date.parse('2026-11-20T00:00:00Z')) {
  const store = openDb(':memory:');
  const sent = [];
  let now = nowMs;
  const dead = new Set();
  const push = createPush(store, {
    send: async (token, env, opts) => {
      sent.push({ token, env, ...opts });
      return dead.has(token) ? { ok: false, status: 410, reason: 'Unregistered' } : { ok: true, status: 200 };
    },
    now: () => now,
    log: { warn() {} },
  });
  const app = createApp(store, { push });
  const register = (body) =>
    app.request('/api/v1/devices', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return { store, push, app, sent, register, dead, setNow: (v) => (now = v) };
}

test('đăng ký máy: kiểm tra token, lưu prefs và danh sách đang cài', async () => {
  const { store, register, app } = setup();
  assert.equal((await register({ token: 'xyz', countryCode: 'VN' })).status, 422);
  const r = await register({
    token: tok('a').toUpperCase(), countryCode: 'vn', language: 'en', environment: 'sandbox',
    trialEnd: '2026-11-21T00:00:00Z', purchased: false, prefs: { newLists: false, bogus: true }, installed: ['1', '2'],
  });
  assert.equal(r.status, 200);
  const d = store.getDevice(tok('a'));
  assert.deepEqual(
    { env: d.environment, cc: d.countryCode, lang: d.language, prefs: d.prefs, installed: d.installed },
    { env: 'sandbox', cc: 'VN', lang: 'en', prefs: { newLists: false }, installed: ['1', '2'] },
  );
  await app.request(`/api/v1/devices/${tok('a')}`, { method: 'DELETE' });
  assert.equal(store.getDevice(tok('a')), null);
});

test('danh sách được duyệt: báo người gửi; danh sách mới: báo máy cùng nước trừ người gửi', async () => {
  const { store, push, sent, register, app } = setup();
  await push.tick(); // lần đầu: coi danh sách có sẵn là đã báo
  await register({ token: tok('a'), countryCode: 'VN', prefs: { approved: true, newLists: true } });
  await register({ token: tok('b'), countryCode: 'VN', prefs: { newLists: true } });
  await register({ token: tok('c'), countryCode: 'US', prefs: { newLists: true } });
  await register({ token: tok('d'), countryCode: 'VN', prefs: { newLists: false } });
  await app.request('/api/v1/submissions', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Lừa đảo', countryCode: 'VN', patterns: ['0241234xxx'], pushToken: tok('a') }),
  });
  const [sub] = store.pendingSubmissions();
  assert.equal(sub.pushToken, undefined); // không lộ ra hàng chờ quản trị
  const r = resolveSubmission(store, sub.id, { action: 'approve' }, { events: push.events });
  await push.idle();
  assert.equal(sent.length, 1);
  assert.equal(sent[0].token, tok('a'));
  assert.match(sent[0].payload.aps.alert.title, /đã được duyệt/);
  assert.deepEqual(sent[0].payload.route, { type: 'list', id: r.list.id });

  sent.length = 0;
  await push.tick();
  assert.deepEqual(sent.map((s) => s.token), [tok('b')]);
  assert.match(sent[0].payload.aps.alert.body, /Lừa đảo/);
  await push.tick();
  assert.equal(sent.length, 1); // không báo lại
});

test('danh sách đang cài có bản mới: chỉ báo máy đã cài', async () => {
  const { store, push, sent, register } = setup();
  const l = store.createList({ name: 'A', countryCode: 'VN', patterns: ['0241234xxx'] });
  await push.tick();
  await register({ token: tok('a'), countryCode: 'VN', installed: [l.id] });
  await register({ token: tok('b'), countryCode: 'VN', installed: [] });
  editList(store, l.id, { action: 'save', name: 'A', patterns: '0241234xxx\n0251234xxx' });
  await push.tick();
  assert.deepEqual(sent.map((s) => s.token), [tok('a')]);
  assert.match(sent[0].payload.aps.alert.title, /bản mới/);
  // Đổi tên không đổi version: không báo.
  editList(store, l.id, { action: 'save', name: 'B', patterns: '0241234xxx\n0251234xxx' });
  await push.tick();
  assert.equal(sent.length, 1);
});

test('nhắc mua theo mốc, chỉ khi bật; thông báo ẩn lúc hết hạn; bỏ mốc quá cũ', async () => {
  const start = Date.parse('2026-11-20T00:00:00Z');
  const { store, push, sent, register, setNow } = setup(start);
  const end = start + 2 * DAY;
  await push.tick();
  await register({ token: tok('a'), countryCode: 'VN', trialEnd: new Date(end).toISOString(), prefs: { reminders: true } });
  await register({ token: tok('b'), countryCode: 'VN', trialEnd: new Date(end).toISOString(), prefs: {} });
  await register({ token: tok('c'), countryCode: 'VN', trialEnd: new Date(end).toISOString(), purchased: true, prefs: { reminders: true } });

  const at = async (ms) => { setNow(end + ms); sent.length = 0; await push.tick(); return sent.map((s) => `${s.token[0]}:${s.pushType ?? 'alert'}`); };
  assert.deepEqual(await at(-2 * DAY), []);
  assert.deepEqual(await at(-DAY + 1000), ['a:alert']);
  assert.deepEqual(await at(1000), ['a:background', 'a:alert', 'b:background']);
  assert.deepEqual(await at(DAY + 1000), ['a:alert']);
  assert.deepEqual(await at(7 * DAY + 1000), ['a:alert']); // mốc 3 ngày đã quá 1 ngày: bỏ, chỉ gửi mốc 7 ngày
  assert.deepEqual(await at(30 * DAY), []);
  assert.equal(store.getDevice(tok('a')).remindersSent, REMINDER_OFFSETS.length);

  // Thống kê: a nhận mốc -1, 0, +1, +7 (bỏ +3 vì trễ); b chỉ nhận thông báo ẩn; c đã mua.
  await register({ token: tok('a'), countryCode: 'VN', trialEnd: new Date(end).toISOString(), purchased: true, prefs: { reminders: true } });
  const st = store.reminderStats(end + 30 * DAY);
  assert.deepEqual(
    { devices: st.devices, purchased: st.purchased, expired: st.expired, inTrial: st.inTrial, remindersOn: st.remindersOn },
    { devices: 3, purchased: 2, expired: 1, inTrial: 0, remindersOn: 2 },
  );
  assert.deepEqual(st.steps, [
    { step: 0, alerts: 1, wakes: 0, purchasedAfter: 1 },
    { step: 1, alerts: 1, wakes: 2, purchasedAfter: 1 },
    { step: 2, alerts: 1, wakes: 0, purchasedAfter: 1 },
    { step: 4, alerts: 1, wakes: 0, purchasedAfter: 1 },
  ]);
  const report = reminderReport(st);
  assert.match(report, /hết hạn chưa mua <b>1<\/b>/);
  assert.match(report, /-1 ngày: <b>1<\/b> người · 1 đã mua/);
  assert.match(report, /Lúc hết hạn: <b>1<\/b> người · 1 đã mua · thông báo ẩn 2/);
  assert.match(report, /\+3 ngày: <b>0<\/b> người/);
});

test('token chết (410) bị xoá', async () => {
  const { store, push, register, dead } = setup();
  const l = store.createList({ name: 'A', countryCode: 'VN', patterns: ['0241234xxx'] });
  await push.tick();
  await register({ token: tok('a'), countryCode: 'VN', installed: [l.id] });
  dead.add(tok('a'));
  editList(store, l.id, { action: 'save', name: 'A', patterns: '0251234xxx' });
  await push.tick();
  assert.equal(store.getDevice(tok('a')), null);
});

test('APNs: gửi đúng header, JWT ES256 kiểm được bằng khoá công khai, đọc lý do lỗi', async () => {
  const http2 = await import('node:http2');
  const { createApns } = await import('../src/apns.js');
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const seen = [];
  const server = http2.createServer();
  server.on('stream', (stream, headers) => {
    let body = '';
    stream.on('data', (d) => (body += d));
    stream.on('end', () => {
      seen.push({ headers, body: JSON.parse(body) });
      const dead = headers[':path'].endsWith('/dead');
      stream.respond({ ':status': dead ? 410 : 200 });
      stream.end(dead ? JSON.stringify({ reason: 'Unregistered' }) : '');
    });
  });
  await new Promise((r) => server.listen(0, r));
  const url = `http://localhost:${server.address().port}`;
  const apns = createApns({
    keyPem: privateKey.export({ type: 'pkcs8', format: 'pem' }), keyId: 'KEY123', teamId: 'TEAM', topic: 'buzz.livyatan.chanso',
    hosts: { production: url, sandbox: url }, log: { warn() {} },
  });
  const ok = await apns.send('abc', 'production', { payload: { aps: { alert: 'hi' } } });
  const gone = await apns.send('dead', 'sandbox', { payload: { aps: { 'content-available': 1 } }, pushType: 'background' });
  apns.close();
  server.close();
  assert.deepEqual(ok, { ok: true, status: 200, reason: '' });
  assert.equal(gone.status, 410);
  assert.equal(gone.reason, 'Unregistered');
  const h = seen[0].headers;
  assert.equal(h[':path'], '/3/device/abc');
  assert.equal(h['apns-topic'], 'buzz.livyatan.chanso');
  assert.equal(h['apns-push-type'], 'alert');
  assert.equal(h['apns-priority'], '10');
  assert.equal(seen[1].headers['apns-push-type'], 'background');
  assert.equal(seen[1].headers['apns-priority'], '5');
  const [head, claims, sig] = h.authorization.replace('bearer ', '').split('.');
  assert.deepEqual(JSON.parse(Buffer.from(head, 'base64url')), { alg: 'ES256', kid: 'KEY123' });
  assert.equal(JSON.parse(Buffer.from(claims, 'base64url')).iss, 'TEAM');
  assert.ok(verify('sha256', Buffer.from(`${head}.${claims}`), { key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(sig, 'base64url')));
});
