import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { runMigrations } from '../src/migrations.js';
import { OFFICIAL_RANGES } from '../src/official.js';
import { cleanPatterns, numberLimitError } from '../src/patterns.js';
import { cleanTags } from '../src/tags.js';

test('mọi dãy chính thức đều hợp lệ, có tag và nguồn https', () => {
  for (const l of OFFICIAL_RANGES) {
    const { valid, invalid } = cleanPatterns(l.patterns);
    assert.deepEqual(invalid, [], l.name);
    assert.equal(valid.length, l.patterns.length, `${l.name}: có dãy trùng`);
    assert.equal(numberLimitError(valid), null, l.name);
    assert.deepEqual(cleanTags(l.tags), l.tags, l.name);
    assert.ok(l.sources.length > 0, l.name);
    for (const s of l.sources) assert.equal(new URL(s.url).protocol, 'https:', s.url);
  }
});

test('bước sửa dữ liệu tạo danh sách cho từng nước, chạy lại không tạo trùng', () => {
  const store = openDb(':memory:');
  runMigrations(store, () => {});
  runMigrations(store, () => {});
  for (const l of OFFICIAL_RANGES) {
    const row = store.findListByName(l.countryCode, l.name);
    assert.ok(row, l.name);
    assert.deepEqual(row.tags, l.tags);
    assert.deepEqual(row.sources, l.sources);
  }
  // Dãy dành cho cuộc gọi giao dịch của ngân hàng không được lọt vào.
  const all = OFFICIAL_RANGES.flatMap((l) => l.patterns.map((p) => `${l.countryCode}:${p}`));
  assert.ok(!all.some((p) => p.startsWith('IN:160') || p.startsWith('CL:600')));
});
