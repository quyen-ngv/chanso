import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDb } from '../src/db.js';
import { seedIfEmpty } from '../src/seed.js';
import { createApp } from '../src/app.js';
import { createStatsCache, inProcess, workerCompute } from '../src/statscache.js';
import { listStats } from '../src/repeats.js';

function setup(opts = {}) {
  const store = openDb(':memory:');
  seedIfEmpty(store, () => {});
  return { store, app: createApp(store, opts.stats ? { stats: opts.stats(store) } : {}) };
}

const submit = (app, patterns) =>
  app.request('http://t/api/v1/submissions', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'x', countryCode: 'VN', patterns }),
  });

test('ETag: gọi lại với If-None-Match nhận 304, dữ liệu đổi thì ETag đổi', async () => {
  const { store, app } = setup();
  const r1 = await app.request('http://t/api/v1/lists?country=VN');
  const etag = r1.headers.get('etag');
  assert.equal(r1.status, 200);
  assert.ok(etag);
  const r2 = await app.request('http://t/api/v1/lists?country=VN', { headers: { 'If-None-Match': etag } });
  assert.equal(r2.status, 304);
  // Cloudflare đổi thành ETag yếu khi nén: vẫn khớp.
  const r3 = await app.request('http://t/api/v1/lists?country=VN', { headers: { 'If-None-Match': 'W/' + etag } });
  assert.equal(r3.status, 304);

  const id = (await r1.json())[0].id;
  const d1 = await app.request(`http://t/api/v1/lists/${id}?preview=1`);
  const dEtag = d1.headers.get('etag');
  assert.equal((await app.request(`http://t/api/v1/lists/${id}?preview=1`, { headers: { 'If-None-Match': dEtag } })).status, 304);

  store.updateList(id, { name: 'Tên mới' });
  const d2 = await app.request(`http://t/api/v1/lists/${id}?preview=1`, { headers: { 'If-None-Match': dEtag } });
  assert.equal(d2.status, 200);
  assert.equal((await d2.json()).name, 'Tên mới');
  const r4 = await app.request('http://t/api/v1/lists?country=VN', { headers: { 'If-None-Match': etag } });
  assert.equal(r4.status, 200);
});

test('lượt tải mới làm /lists đổi userCount, 304 vẫn tính lượt tải', async () => {
  const { store, app } = setup();
  const lists = await (await app.request('http://t/api/v1/lists?country=VN')).json();
  const id = lists[0].id;
  const d = await app.request(`http://t/api/v1/lists/${id}`);
  const etag = d.headers.get('etag');
  assert.equal((await app.request(`http://t/api/v1/lists/${id}`, { headers: { 'If-None-Match': etag } })).status, 304);
  assert.equal(store.getList(id).userCount, lists[0].userCount + 2);
  const after = await (await app.request('http://t/api/v1/lists?country=VN')).json();
  assert.equal(after.find((l) => l.id === id).userCount, lists[0].userCount + 2);
});

test('huy hiệu: chỉ tính lại khi dữ liệu đổi; đang tính thì trả bản cũ ngay', async () => {
  let calls = 0;
  let release;
  const gate = () => new Promise((r) => (release = r));
  let blocking = false;
  const { store, app } = setup({
    stats: (store) =>
      createStatsCache(store, {
        compute: async (country) => {
          calls++;
          if (blocking) await gate();
          return inProcess(store)(country);
        },
      }),
  });
  const url = 'http://t/api/v1/lists?country=VN';
  await app.request(url);
  await app.request(url);
  assert.equal(calls, 1, 'không tính lại khi dữ liệu không đổi');

  const id = (await (await app.request(url)).json())[0].id;
  const p = store.getList(id).patterns[0];
  blocking = true;
  assert.equal((await submit(app, [p])).status, 202);
  // Dữ liệu đổi: trả bản cũ ngay, không chờ phép tính đang chạy.
  const stale = await (await app.request(url)).json();
  assert.equal(calls, 2);
  assert.equal(stale.find((l) => l.id === id).reporters, 0);
  release();
  await new Promise((r) => setTimeout(r, 10));
  const fresh = await (await app.request(url)).json();
  assert.equal(fresh.find((l) => l.id === id).reporters, 1);
  const detail = await (await app.request(`http://t/api/v1/lists/${id}?preview=1`)).json();
  assert.equal(detail.patternStats[p].reporters, 1);
});

test('worker thread tính huy hiệu giống hệt khi tính trong tiến trình', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'chanso-'));
  try {
    const path = join(dir, 'db.sqlite');
    const store = openDb(path);
    seedIfEmpty(store, () => {});
    const l = store.listsForCountry('VN')[0];
    store.addSubmission({ name: 'a', countryCode: 'VN', patterns: [l.patterns[0]] });
    const compute = workerCompute(path);
    const viaWorker = await compute('VN');
    const direct = listStats(store, store.listsForCountry('VN').filter((x) => !x.hidden));
    assert.deepEqual(viaWorker, direct);
    assert.equal(viaWorker.get(l.id).reporters, 1);
    await compute.close();
    store.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('Cache-Control: xem trước cho Cloudflare giữ 60 giây, tải thật thì không', async () => {
  const { app } = setup();
  const id = (await (await app.request('http://t/api/v1/lists?country=VN')).json())[0].id;
  assert.equal((await app.request(`http://t/api/v1/lists/${id}?preview=1`)).headers.get('cache-control'), 'public, max-age=60');
  assert.equal((await app.request(`http://t/api/v1/lists/${id}`)).headers.get('cache-control'), 'private, no-cache');
});
