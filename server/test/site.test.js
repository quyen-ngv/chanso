import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { createApp } from '../src/app.js';
import { cleanQuery, covers } from '../src/site.js';

function setup() {
  const store = openDb(':memory:');
  const scam = store.createList({ name: 'Máy bàn lừa đảo', countryCode: 'VN', patterns: ['0287300xxxx', '02499950012'], tags: ['scam'] });
  const hidden = store.createList({ name: 'Bí mật', countryCode: 'VN', patterns: ['0241111xxxx'] });
  store.updateList(hidden.id, { hidden: true });
  return { store, scam, hidden, app: createApp(store, { publicUrl: 'https://example.test' }) };
}
const get = (app, path) => app.request('http://t' + path);

test('covers và cleanQuery', () => {
  assert.ok(covers('0287300xxxx', '02873001234'));
  assert.ok(covers('02873xxxxxx', '0287300xxxx'));
  assert.ok(!covers('0287300xxxx', '02873011234'));
  assert.ok(!covers('0287300xxxx', '0287300123'));
  assert.equal(cleanQuery('028 7300.1234'), '02873001234');
  assert.equal(cleanQuery('+84 28 7300 1234'), '02873001234');
  assert.equal(cleanQuery('842873001234'), '02873001234');
  assert.equal(cleanQuery('abc'), null);
  assert.equal(cleanQuery('123'), null);
});

test('trang chủ: bài hướng dẫn, có canonical và JSON-LD, không đăng tên danh sách hay dãy số', async () => {
  const { app } = setup();
  const r = await get(app, '/');
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type'), /text\/html/);
  const t = await r.text();
  assert.match(t, /<h1>Cách chặn số điện thoại trên iPhone<\/h1>/);
  assert.match(t, /<link rel="canonical" href="https:\/\/example\.test\/"/);
  assert.match(t, /"@type":"FAQPage"/);
  assert.match(t, /"@type":"Article"/);
  assert.doesNotMatch(t, /Máy bàn lừa đảo|Bí mật|02499950012/);
  // JSON-LD phải là JSON hợp lệ.
  for (const m of t.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)) JSON.parse(m[1]);
});

test('trang chủ tiếng Anh ở /en, hai bản trỏ hreflang sang nhau', async () => {
  const { app } = setup();
  const r = await get(app, '/en');
  assert.equal(r.status, 200);
  const t = await r.text();
  assert.match(t, /<html lang="en">/);
  assert.match(t, /<h1>How to block phone numbers on iPhone<\/h1>/);
  assert.match(t, /<link rel="canonical" href="https:\/\/example\.test\/en"/);
  assert.match(t, /hreflang="vi" href="https:\/\/example\.test\/"/);
  assert.doesNotMatch(t, /Máy bàn lừa đảo|02499950012/);
  for (const m of t.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)) JSON.parse(m[1]);
  const vi = await (await get(app, '/')).text();
  assert.match(vi, /<html lang="vi">/);
  assert.match(vi, /hreflang="en" href="https:\/\/example\.test\/en"/);
  assert.match(await (await get(app, '/sitemap.xml')).text(), /<loc>https:\/\/example\.test\/en<\/loc>/);
});

test('tự nhận ngôn ngữ theo nước của IP: ngoài Việt Nam được chuyển sang bản tiếng Anh', async () => {
  const { app } = setup();
  const go = (path, country, ua) =>
    app.request('http://t' + path, { headers: { ...(country && { 'CF-IPCountry': country }), ...(ua && { 'User-Agent': ua }) } });
  const us = await go('/', 'US');
  assert.equal(us.status, 302);
  assert.equal(us.headers.get('location'), '/en');
  assert.match(us.headers.get('cache-control'), /no-store/);
  assert.equal((await go('/support', 'JP')).headers.get('location'), '/en/support');
  // Ở Việt Nam, không rõ nước, không có header, hoặc tự chọn ?hl=vi: giữ bản tiếng Việt.
  for (const cc of ['VN', 'XX', 'T1', undefined]) assert.equal((await go('/', cc)).status, 200);
  assert.equal((await go('/?hl=vi', 'US')).status, 200);
  assert.equal((await go('/support?hl=vi', 'US')).status, 200);
  assert.match((await go('/', 'VN')).headers.get('cache-control'), /private/);
  // Googlebot thu thập từ Mỹ vẫn phải thấy bản tiếng Việt ở /.
  assert.equal((await go('/', 'US', 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)')).status, 200);
  // Bản tiếng Anh không chuyển ngược lại.
  assert.equal((await go('/en', 'VN')).status, 200);
});

test('không có trang liệt kê số', async () => {
  const { app, scam } = setup();
  assert.equal((await get(app, '/danh-sach')).status, 404);
  assert.equal((await get(app, `/danh-sach/${scam.id}`)).status, 404);
});

test('tra số: số nằm trong dãy thì 200, không có thì 404; trang nào cũng noindex và không tính lượt tải', async () => {
  const { app, store, scam } = setup();
  const hit = await get(app, '/so/02873001234');
  assert.equal(hit.status, 200);
  const t = await hit.text();
  assert.match(t, /<title>02873001234 là số gì\?/);
  assert.match(t, /\+842873001234/);
  assert.doesNotMatch(t, /lừa đảo|Lừa đảo/);
  assert.match(t, /có trong danh sách chặn của Chanso/);
  assert.match(t, /name="robots" content="noindex"/);
  assert.doesNotMatch(t, /href="\/(so|danh-sach)\//);
  assert.equal(store.getList(scam.id).userCount, 0);

  assert.equal((await get(app, '/so/0287300xxxx')).status, 200);
  assert.equal((await get(app, '/so/02499950012')).status, 200);

  const miss = await get(app, '/so/02873011234');
  assert.equal(miss.status, 404);
  assert.match(await miss.text(), /name="robots" content="noindex"/);
  // Dãy của danh sách ẩn không lộ ra.
  assert.equal((await get(app, '/so/02411111234')).status, 404);
  assert.equal((await get(app, '/so/abc')).status, 404);
});

test('tra số: chuyển về địa chỉ chuẩn', async () => {
  const { app } = setup();
  const a = await get(app, '/so?q=' + encodeURIComponent('+84 28 7300 1234'));
  assert.equal(a.status, 302);
  assert.equal(a.headers.get('location'), '/so/02873001234');
  const b = await get(app, '/so/028.7300.1234');
  assert.equal(b.status, 301);
  assert.equal(b.headers.get('location'), '/so/02873001234');
  assert.equal((await get(app, '/so?q=')).headers.get('location'), '/');
});

test('sitemap và robots', async () => {
  const { app } = setup();
  const x = await (await get(app, '/sitemap.xml')).text();
  assert.match(x, /<loc>https:\/\/example\.test\/<\/loc>/);
  assert.doesNotMatch(x, /\/so\/|danh-sach|0287300|0241111/);
  assert.equal(await (await get(app, '/google4957a185296334da.html')).text(), 'google-site-verification: google4957a185296334da.html');
  const rb = await (await get(app, '/robots.txt')).text();
  assert.match(rb, /Sitemap: https:\/\/example\.test\/sitemap\.xml/);
  assert.match(rb, /Disallow: \/api\//);
  assert.match(rb, /Disallow: \/so/);
});

test('ô nhập có cỡ chữ từ 16px để iPhone không tự phóng to', async () => {
  const { app } = setup();
  const css = (await (await get(app, '/')).text()).match(/<style>([\s\S]*?)<\/style>/)[1];
  const rule = css.match(/form\.lookup input\{([^}]*)\}/)[1];
  assert.match(rule, /font-size:1[6-9]px/);
  // Khai báo font viết tắt sai cú pháp làm trình duyệt bỏ cả dòng và dùng cỡ chữ mặc định nhỏ hơn 16px.
  assert.doesNotMatch(css, /font:[^;}]*\binherit\b[^;}]*\d/);
});
