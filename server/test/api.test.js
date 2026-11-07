import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { seedIfEmpty } from '../src/seed.js';
import { createApp } from '../src/app.js';
import { cleanPatterns } from '../src/patterns.js';

const PIN = '20261107';
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/; // dạng JSONDecoder .iso8601 của Swift đọc được

function setup() {
  const store = openDb(':memory:');
  seedIfEmpty(store, () => {});
  const app = createApp(store, { adminPin: PIN, sessionSecret: 's', secureCookie: false });
  return { store, app };
}

async function login(app) {
  const res = await app.request('http://t/admin/login', {
    method: 'POST',
    headers: { origin: 'http://t', host: 't', 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ pin: PIN }),
  });
  assert.equal(res.status, 303);
  return res.headers.get('set-cookie').split(';')[0];
}

const form = (cookie, data) => ({
  method: 'POST',
  headers: { cookie, origin: 'http://t', host: 't', 'content-type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams(data),
});

test('kiểm tra dãy số', () => {
  const { valid, invalid } = cleanPatterns(['0241 234 XXX', '0241-234-xxx', '12345', '0xxxxxxx', '+84912345678', '09123456789012']);
  assert.deepEqual(valid, ['0241234xxx']);
  assert.equal(invalid.length, 4);
});

test('GET /lists trả tóm tắt đúng trường', async () => {
  const { app } = setup();
  const res = await app.request('/api/v1/lists?country=vn');
  assert.equal(res.status, 200);
  const lists = await res.json();
  assert.equal(lists.length, 3);
  for (const l of lists) {
    assert.deepEqual(Object.keys(l).sort(), [
      'countryCode', 'id', 'name', 'numberCount', 'patternCount', 'updatedAt', 'userCount', 'version',
    ]);
    assert.equal(l.countryCode, 'VN');
    assert.match(l.updatedAt, ISO);
  }
  assert.equal((await (await app.request('/api/v1/lists?country=US')).json()).length, 0);
  assert.equal((await app.request('/api/v1/lists')).status, 400);
});

test('GET /lists/{id} kèm patterns và đếm lượt tải', async () => {
  const { app } = setup();
  const res = await app.request('/api/v1/lists/vn-telesale-ha-noi');
  const d = await res.json();
  assert.deepEqual(Object.keys(d).sort(), ['countryCode', 'id', 'name', 'patterns', 'updatedAt', 'version']);
  assert.ok(d.patterns.includes('024712xxxxx'));
  const [l] = (await (await app.request('/api/v1/lists?country=VN')).json()).filter((x) => x.id === d.id);
  assert.equal(l.userCount, 1);
  assert.equal((await app.request('/api/v1/lists/khong-co')).status, 404);
});

test('POST /submissions vào hàng chờ, không lưu appVersion', async () => {
  const { app, store } = setup();
  const post = (body) =>
    app.request('/api/v1/submissions', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  const ok = await post({ name: 'Thử', countryCode: 'VN', patterns: ['0901234xxx', 'abc'], appVersion: '1.0' });
  assert.equal(ok.status, 202);
  const [s] = store.pendingSubmissions();
  assert.deepEqual(s.patterns, ['0901234xxx']);
  assert.ok(!JSON.stringify(store.db.prepare('SELECT * FROM submissions').all()).includes('1.0'));
  assert.equal((await post({ name: 'Thử', countryCode: 'VN', patterns: ['abc'] })).status, 422);
  assert.equal((await post({ name: '', countryCode: 'VN', patterns: ['0901234xxx'] })).status, 422);
  assert.equal((await post({ name: 'a', countryCode: 'VNM', patterns: ['0901234xxx'] })).status, 422);
  // Danh sách mới chưa duyệt thì chưa hiện cho app.
  assert.equal((await (await app.request('/api/v1/lists?country=VN')).json()).length, 3);
});

test('quản trị: đăng nhập, duyệt, gộp, sửa tăng version', async () => {
  const { app, store } = setup();
  assert.equal((await app.request('/admin')).status, 303);
  const bad = await app.request('http://t/admin/login', form('', { pin: '00000000' }));
  assert.equal(bad.status, 401);
  const evil = await app.request('http://t/admin/login', { ...form('', { pin: PIN }), headers: { origin: 'https://evil.example', host: 't', 'content-type': 'application/x-www-form-urlencoded' } });
  assert.equal(evil.status, 403);

  const cookie = await login(app);
  store.addSubmission({ name: 'Mới', countryCode: 'VN', patterns: ['0912345xxx'] });
  store.addSubmission({ name: 'Gộp', countryCode: 'VN', patterns: ['024712xxxxx', '0241234xxxx'] });
  store.addSubmission({ name: 'Rác', countryCode: 'VN', patterns: ['0999999xxx'] });
  const [a, b, c] = store.pendingSubmissions();

  let r = await app.request(`http://t/admin/submissions/${a.id}`, form(cookie, { action: 'approve', name: 'Bảo hiểm', patterns: '0912345xxx' }));
  assert.equal(r.status, 303);
  r = await app.request(`http://t/admin/submissions/${b.id}`, form(cookie, { action: 'merge', target: 'vn-telesale-ha-noi', patterns: '024712xxxxx\n0241234xxxx' }));
  assert.equal(r.status, 303);
  assert.equal(store.getList('vn-telesale-ha-noi').version, 2);
  assert.equal(store.getList('vn-telesale-ha-noi').patternCount, 5);
  r = await app.request(`http://t/admin/submissions/${c.id}`, form(cookie, { action: 'reject' }));
  assert.equal(r.status, 303);
  assert.equal(store.countPending(), 0);

  const names = (await (await app.request('/api/v1/lists?country=VN')).json()).map((l) => l.name);
  assert.ok(names.includes('Bảo hiểm'));

  // Đổi tên: version giữ nguyên. Đổi dãy số: version tăng.
  const id = 'vn-telesale-tp-hcm';
  const pats = store.getList(id).patterns.join('\n');
  await app.request(`http://t/admin/lists/${id}`, form(cookie, { action: 'save', name: 'Sài Gòn', patterns: pats }));
  assert.equal(store.getList(id).version, 1);
  await app.request(`http://t/admin/lists/${id}`, form(cookie, { action: 'save', name: 'Sài Gòn', patterns: pats + '\n028380xxxxx' }));
  assert.equal(store.getList(id).version, 2);
  // Ẩn thì app không thấy.
  await app.request(`http://t/admin/lists/${id}`, form(cookie, { action: 'save', name: 'Sài Gòn', patterns: pats, hidden: 'on' }));
  assert.equal((await app.request(`/api/v1/lists/${id}`)).status, 404);
});

test('PIN: phải đúng 8 chữ số, sai nhiều lần thì bị chặn', async () => {
  const store = openDb(':memory:');
  for (const bad of ['', '1234567', '123456789', 'abcdefgh']) {
    assert.throws(() => createApp(store, { adminPin: bad, sessionSecret: 's' }));
  }
  const app = createApp(store, { adminPin: PIN, sessionSecret: 's', secureCookie: false });
  const tryPin = (pin, ip = '1.1.1.1') =>
    app.request('http://t/admin/login', {
      method: 'POST',
      headers: { origin: 'http://t', host: 't', 'cf-connecting-ip': ip, 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ pin }),
    });
  for (let i = 0; i < 5; i++) assert.equal((await tryPin('11111111')).status, 401);
  // IP này bị chặn kể cả khi nhập đúng; IP khác vẫn vào được.
  assert.equal((await tryPin(PIN)).status, 429);
  assert.equal((await tryPin(PIN, '2.2.2.2')).status, 303);
});

test('giới hạn 1.000.000 số mỗi danh sách', async () => {
  const { app, store } = setup();
  const lists = await (await app.request('/api/v1/lists?country=VN')).json();
  for (const l of lists) {
    assert.ok(l.numberCount <= 1_000_000, `${l.id}: ${l.numberCount}`);
    const d = await (await app.request(`/api/v1/lists/${l.id}`)).json();
    assert.equal(l.numberCount, d.patterns.reduce((s, p) => s + 10 ** (p.split('x').length - 1), 0));
  }

  const post = (patterns) =>
    app.request('/api/v1/submissions', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Lớn', countryCode: 'VN', patterns, appVersion: '1.0' }),
    });
  // Đúng 1.000.000 thì được, hơn thì bị từ chối với lỗi rõ ràng.
  assert.equal((await post(['09xxxxxx00', '0912345678'])).status, 422);
  assert.equal((await post(['090xxxxxx1'])).status, 202);
  const big = await post(['090xxxxxx2', '091xxxxxx3']);
  assert.equal(big.status, 422);
  const body = await big.json();
  assert.equal(body.code, 'too_many_numbers');
  assert.equal(body.numberCount, 2_000_000);
  assert.match(body.error, /vượt giới hạn 1\.000\.000 số/);

  // Quản trị: duyệt, gộp, sửa đều bị chặn khi vượt.
  const cookie = await login(app);
  store.addSubmission({ name: 'Vừa', countryCode: 'VN', patterns: ['0912xxxxxx'] });
  const sub = store.pendingSubmissions().find((s) => s.name === 'Vừa');
  let r = await app.request(`http://t/admin/submissions/${sub.id}`, form(cookie, { action: 'approve', name: 'X', patterns: '0912xxxxxx\n0913xxxxxx' }));
  assert.equal(r.status, 422);
  assert.match(await r.text(), /vượt giới hạn/);
  r = await app.request(`http://t/admin/submissions/${sub.id}`, form(cookie, { action: 'merge', target: 'vn-telesale-ha-noi', patterns: '0912xxxxxx' }));
  assert.equal(r.status, 422);
  assert.equal(store.getList('vn-telesale-ha-noi').version, 1);
  r = await app.request('http://t/admin/lists/vn-telesale-tp-hcm', form(cookie, { action: 'save', name: 'HCM', patterns: '028xxxxxx11\n029xxxxxx11' }));
  assert.equal(r.status, 422);
  assert.equal(store.getList('vn-telesale-tp-hcm').version, 1);

  // Danh sách cũ đã vượt (có từ trước khi có giới hạn) thì app không thấy, không tải được.
  store.db.prepare("UPDATE lists SET number_count = 2000000 WHERE id = 'vn-telesale-tp-hcm'").run();
  const ids = (await (await app.request('/api/v1/lists?country=VN')).json()).map((l) => l.id);
  assert.ok(!ids.includes('vn-telesale-tp-hcm'));
  assert.equal((await app.request('/api/v1/lists/vn-telesale-tp-hcm')).status, 404);
});

test('nâng cấp mẫu cũ 5 triệu số, không đụng danh sách quản trị đã sửa', async () => {
  const { SAMPLE_LISTS, upgradeSamples } = await import('../src/seed.js');
  const store = openDb(':memory:');
  for (const s of SAMPLE_LISTS) store.createList({ id: s.id, name: s.name, countryCode: 'VN', patterns: cleanPatterns(s.previous).valid });
  store.updateList('vn-telesale-tp-hcm', { patterns: ['028710xxxxx'] }); // quản trị đã sửa
  assert.equal(upgradeSamples(store, () => {}), 2);
  assert.equal(store.getList('vn-telesale-ha-noi').numberCount, 400_000);
  assert.equal(store.getList('vn-telesale-ha-noi').version, 2);
  assert.deepEqual(store.getList('vn-telesale-tp-hcm').patterns, ['028710xxxxx']);
  assert.equal(upgradeSamples(store, () => {}), 0);
});
