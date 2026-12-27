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
  const { valid, invalid } = cleanPatterns(['0241 234 XXX', '0241-234-xxx', '12345', '0xxxxxxxx', '+84912345678', '09123456789012', '0241xxxxxxx']);
  // 7 chữ x (10 triệu số) được, 8 chữ x thì không.
  assert.deepEqual(valid, ['0241234xxx', '0241xxxxxxx']);
  assert.equal(invalid.length, 4);
  assert.match(invalid.find((i) => i.input === '0xxxxxxxx').reason, /tối đa 7 chữ x/);
});

test('GET /lists trả tóm tắt đúng trường', async () => {
  const { app } = setup();
  const res = await app.request('/api/v1/lists?country=vn');
  assert.equal(res.status, 200);
  const lists = await res.json();
  assert.equal(lists.length, 3);
  for (const l of lists) {
    assert.deepEqual(Object.keys(l).sort(), [
      'countryCode', 'id', 'name', 'numberCount', 'patternCount', 'reporters', 'scans', 'sourceCount', 'tags',
      'updatedAt', 'userCount', 'verified', 'version',
    ]);
    assert.equal(l.countryCode, 'VN');
    assert.match(l.updatedAt, ISO);
  }
  assert.equal((await (await app.request('/api/v1/lists?country=US')).json()).length, 0);
  assert.equal((await app.request('/api/v1/lists')).status, 400);
});

test('GET /lists/{id} kèm patterns và đếm lượt tải', async () => {
  const { app } = setup();
  const res = await app.request('/api/v1/lists/1');
  const d = await res.json();
  assert.deepEqual(Object.keys(d).sort(), [
    'countryCode', 'id', 'name', 'patternStats', 'patterns', 'reporters', 'scans', 'sources', 'tags', 'updatedAt',
    'verified', 'version',
  ]);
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
  // Tên không bắt buộc ở máy chủ (app cũ): bỏ trống hoặc thiếu thì lưu tên tạm.
  assert.equal((await post({ name: '   ', countryCode: 'VN', patterns: ['0901235xxx'] })).status, 202);
  assert.equal((await post({ countryCode: 'VN', patterns: ['0901236xxx'] })).status, 202);
  const unnamed = store.pendingSubmissions().filter((x) => x.name === 'Chưa đặt tên');
  assert.equal(unnamed.length, 2);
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
  r = await app.request(`http://t/admin/submissions/${b.id}`, form(cookie, { action: 'merge', target: '1', patterns: '024712xxxxx\n0241234xxxx' }));
  assert.equal(r.status, 303);
  assert.equal(store.getList('1').version, 2);
  assert.equal(store.getList('1').patternCount, 5);
  r = await app.request(`http://t/admin/submissions/${c.id}`, form(cookie, { action: 'reject' }));
  assert.equal(r.status, 303);
  assert.equal(store.countPending(), 0);

  const names = (await (await app.request('/api/v1/lists?country=VN')).json()).map((l) => l.name);
  assert.ok(names.includes('Bảo hiểm'));

  // Đổi tên: version giữ nguyên. Đổi dãy số: version tăng.
  const id = '2';
  const pats = store.getList(id).patterns.join('\n');
  await app.request(`http://t/admin/lists/${id}`, form(cookie, { action: 'save', name: 'Sài Gòn', patterns: pats }));
  assert.equal(store.getList(id).version, 1);
  await app.request(`http://t/admin/lists/${id}`, form(cookie, { action: 'save', name: 'Sài Gòn', patterns: pats + '\n028380xxxxx' }));
  assert.equal(store.getList(id).version, 2);
  // Ẩn thì app không thấy.
  await app.request(`http://t/admin/lists/${id}`, form(cookie, { action: 'save', name: 'Sài Gòn', patterns: pats, hidden: 'on' }));
  assert.equal((await app.request(`/api/v1/lists/${id}`)).status, 404);
});

test('không truyền adminPin thì không có trang /admin', async () => {
  const store = openDb(':memory:');
  seedIfEmpty(store, () => {});
  const app = createApp(store, {});
  assert.equal((await app.request('/admin')).status, 404);
  assert.equal((await app.request('/admin/login')).status, 404);
  assert.equal((await app.request('http://t/admin/login', form('', { pin: PIN }))).status, 404);
  const privacy = await (await app.request('/privacy')).text();
  assert.doesNotMatch(privacy, /PIN/);
  assert.match(privacy, /Telegram/);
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

test('giới hạn 100.000.000 số mỗi danh sách', async () => {
  const { app, store } = setup();
  const lists = await (await app.request('/api/v1/lists?country=VN')).json();
  for (const l of lists) {
    assert.ok(l.numberCount <= 100_000_000, `${l.id}: ${l.numberCount}`);
    const d = await (await app.request(`/api/v1/lists/${l.id}`)).json();
    assert.equal(l.numberCount, d.patterns.reduce((s, p) => s + 10 ** (p.split('x').length - 1), 0));
  }

  const post = (patterns) =>
    app.request('/api/v1/submissions', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Lớn', countryCode: 'VN', patterns, appVersion: '1.0' }),
    });
  // Mỗi dãy 7 chữ x = 10.000.000 số. Đúng 100.000.000 thì được, hơn thì bị từ chối với lỗi rõ ràng.
  const million = (n, tail = '1') => Array.from({ length: n }, (_, i) => `09${i}xxxxxxx${tail}`);
  assert.equal((await post(million(10))).status, 202);
  assert.equal((await post([...million(10, '2'), '0912345678'])).status, 422);
  const big = await post(million(11, '3'));
  assert.equal(big.status, 422);
  const body = await big.json();
  assert.equal(body.code, 'too_many_numbers');
  assert.equal(body.numberCount, 110_000_000);
  assert.equal(body.maxNumberCount, 100_000_000);
  assert.match(body.error, /nở ra 110\.000\.000 số, vượt giới hạn 100\.000\.000 số/);

  // Quản trị: duyệt, gộp, sửa đều bị chặn khi vượt.
  const cookie = await login(app);
  store.addSubmission({ name: 'Vừa', countryCode: 'VN', patterns: million(10, '4') });
  const sub = store.pendingSubmissions().find((s) => s.name === 'Vừa');
  let r = await app.request(`http://t/admin/submissions/${sub.id}`, form(cookie, { action: 'approve', name: 'X', patterns: million(11, '4').join('\n') }));
  assert.equal(r.status, 422);
  assert.match(await r.text(), /vượt giới hạn/);
  // Hà Nội 400.000 + 100.000.000 sau khi gộp thì vượt.
  r = await app.request(`http://t/admin/submissions/${sub.id}`, form(cookie, { action: 'merge', target: '1', patterns: million(10, '4').join('\n') }));
  assert.equal(r.status, 422);
  assert.equal(store.getList('1').version, 1);
  r = await app.request('http://t/admin/lists/2', form(cookie, { action: 'save', name: 'HCM', patterns: million(11, '5').join('\n') }));
  assert.equal(r.status, 422);
  assert.equal(store.getList('2').version, 1);
  // Trong giới hạn thì duyệt được.
  r = await app.request(`http://t/admin/submissions/${sub.id}`, form(cookie, { action: 'approve', name: 'Trăm triệu', patterns: million(10, '4').join('\n') }));
  assert.equal(r.status, 303);

  // Danh sách cũ đã vượt (có từ trước khi có giới hạn) thì app không thấy, không tải được.
  store.db.prepare("UPDATE lists SET number_count = 110000000 WHERE id = '2'").run();
  const ids = (await (await app.request('/api/v1/lists?country=VN')).json()).map((l) => l.id);
  assert.ok(!ids.includes('2'));
  assert.equal((await app.request('/api/v1/lists/2')).status, 404);
});

test('VPBank: tạo một lần, đúng 5 dãy và 3.101.000 số, không ghi đè lần sau', async () => {
  const { runMigrations, VPBANK } = await import('../src/migrations.js');
  const { app, store } = setup();
  runMigrations(store, () => {});
  const l = (await (await app.request('/api/v1/lists?country=VN')).json()).find((x) => x.name === 'VPBank');
  assert.ok(l);
  assert.equal(l.numberCount, 3_101_000);
  assert.equal(l.patternCount, 5);
  const d = await (await app.request(`/api/v1/lists/${l.id}`)).json();
  assert.deepEqual(d.patterns, [...VPBANK.patterns].sort());
  // Quản trị sửa sau đó thì lần khởi động sau không ghi đè.
  store.updateList(l.id, { patterns: ['0248900xxx'] });
  runMigrations(store, () => {});
  assert.deepEqual(store.getList(l.id).patterns, ['0248900xxx']);

  // Đã có danh sách "vpbank" (khác mã) thì cập nhật nó, không tạo bản thứ hai.
  const s2 = openDb(':memory:');
  const old = s2.createList({ name: 'vpbank', countryCode: 'VN', patterns: ['0248900xxx'] });
  runMigrations(s2, () => {});
  assert.equal(s2.allLists().filter((x) => x.countryCode === 'VN').length, 1);
  const up = s2.getList(old.id);
  assert.equal(up.name, 'VPBank');
  assert.equal(up.numberCount, 3_101_000);
  assert.equal(up.version, 2);
});

test('nâng cấp mẫu cũ 5 triệu số, không đụng danh sách quản trị đã sửa', async () => {
  const { SAMPLE_LISTS, upgradeSamples } = await import('../src/seed.js');
  const store = openDb(':memory:');
  for (const s of SAMPLE_LISTS) store.createList({ name: s.name, countryCode: 'VN', patterns: cleanPatterns(s.previous).valid });
  store.updateList('2', { patterns: ['028710xxxxx'] }); // quản trị đã sửa
  assert.equal(upgradeSamples(store, () => {}), 2);
  assert.equal(store.getList('1').numberCount, 400_000);
  assert.equal(store.getList('1').version, 2);
  assert.deepEqual(store.getList('2').patterns, ['028710xxxxx']);
  assert.equal(upgradeSamples(store, () => {}), 0);
});

test('mã danh sách là số tăng dần, không dùng lại, cho trùng tên', async () => {
  const { app, store } = setup();
  const lists = await (await app.request('/api/v1/lists?country=VN')).json();
  assert.deepEqual(lists.map((l) => l.id).sort(), ['1', '2', '3']);
  for (const l of lists) assert.equal(typeof l.id, 'string'); // app đọc id là String

  // Xoá mã lớn nhất rồi tạo mới: không dùng lại "3".
  store.deleteList('3');
  assert.equal(store.createList({ name: 'Mới', countryCode: 'VN', patterns: ['0901234xxx'] }).id, '4');

  // Trùng tên vẫn duyệt được thành danh sách riêng, mã khác nhau, app thấy cả hai.
  const cookie = await login(app);
  store.addSubmission({ name: 'Telesale Hà Nội', countryCode: 'VN', patterns: ['0911111xxx'] });
  const sub = store.pendingSubmissions()[0];
  const r = await app.request(`http://t/admin/submissions/${sub.id}`, form(cookie, { action: 'approve', name: 'Telesale Hà Nội', patterns: '0911111xxx' }));
  assert.equal(r.status, 303);
  const same = (await (await app.request('/api/v1/lists?country=VN')).json()).filter((l) => l.name === 'Telesale Hà Nội');
  assert.deepEqual(same.map((l) => l.id).sort(), ['1', '5']);
  // Mở xem từng danh sách để thấy dãy bên trong khác nhau; ?preview=1 không tính lượt tải.
  const a = await (await app.request('/api/v1/lists/1?preview=1')).json();
  const b = await (await app.request('/api/v1/lists/5?preview=1')).json();
  assert.notDeepEqual(a.patterns, b.patterns);
  assert.deepEqual(b.patterns, ['0911111xxx']);
  assert.equal(store.getList('1').userCount, 0);
  await app.request('/api/v1/lists/1');
  assert.equal(store.getList('1').userCount, 1);
  // Trang quản trị hiện mã để phân biệt.
  assert.match(await (await app.request('http://t/admin/lists', { headers: { cookie } })).text(), /#5/);
});

test('đổi mã chữ cũ sang mã số một lần', async () => {
  const { runMigrations } = await import('../src/migrations.js');
  const store = openDb(':memory:');
  // Giống VM: danh sách mẫu đã đổi tên thành VPBank, mã chữ cũ.
  store.createList({ id: 'vn-telesale-ha-noi', name: 'VPBank', countryCode: 'VN', patterns: ['0248900xxx'] });
  store.createList({ id: 'a1b2c3d4e5f6', name: 'Khác', countryCode: 'VN', patterns: ['0901234xxx'] });
  const logs = [];
  runMigrations(store, (m) => logs.push(m));
  const vn = store.allLists().filter((l) => l.countryCode === 'VN');
  assert.deepEqual(vn.map((l) => [l.id, l.name]).sort(), [['1', 'VPBank'], ['2', 'Khác']]);
  assert.equal(store.getList('1').numberCount, 3_101_000); // VPBank chạy trước, giữ nguyên khi đổi mã
  assert.ok(logs.some((m) => m.includes('vn-telesale-ha-noi -> 1')));
  const before = store.allLists().length;
  assert.equal(store.createList({ name: 'Tiếp', countryCode: 'VN', patterns: ['0901234xxx'] }).id, String(before + 1));
  runMigrations(store, () => {});
  assert.equal(store.allLists().length, before + 1);
});

test('trang /privacy song ngữ; Hỗ trợ tách /support (Việt) và /en/support (Anh)', async () => {
  const { app } = setup();
  const priv = await app.request('/privacy');
  assert.equal(priv.status, 200);
  assert.match(priv.headers.get('content-type'), /text\/html/);
  const p = await priv.text();
  for (const s of ['Chính sách quyền riêng tư', 'Privacy Policy', 'ngquangdat13@gmail.com', 'Vision', 'không ghi địa chỉ IP', 'does not log app users', 'id="vi"', 'id="en"']) {
    assert.ok(p.includes(s), `privacy thiếu: ${s}`);
  }
  // Email nằm trong email_off để Cloudflare không mã hoá.
  assert.ok(p.includes('<!--email_off--><a href="mailto:ngquangdat13@gmail.com">ngquangdat13@gmail.com</a><!--/email_off-->'));
  const sup = await app.request('/support');
  assert.equal(sup.status, 200);
  const t = await sup.text();
  for (const s of ['Chặn cuộc gọi &amp; Nhận dạng', 'Gần đây', '100.000.000', 'Danh bạ', 'ngquangdat13@gmail.com', 'href="/en/support"']) {
    assert.ok(t.includes(s), `support thiếu: ${s}`);
  }
  assert.ok(!t.includes('Call Blocking'));
  const en = await app.request('/en/support');
  assert.equal(en.status, 200);
  const e = await en.text();
  for (const s of ['<html lang="en">', 'Call Blocking &amp; Identification', 'Recents', '100,000,000', 'Contacts', 'ngquangdat13@gmail.com', 'href="/support?hl=vi"']) {
    assert.ok(e.includes(s), `support tiếng Anh thiếu: ${s}`);
  }
  assert.ok(!e.includes('Gần đây'));
});
