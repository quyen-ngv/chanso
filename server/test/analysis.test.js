import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { analyzePatterns, overview } from '../src/analysis.js';

function setup() {
  const store = openDb(':memory:');
  const a = store.createList({ name: 'Máy bàn', countryCode: 'VN', patterns: ['02873001111', '02873002222', '0241234xxxx', '02499990000'] });
  const add = (patterns, countryCode = 'VN') => store.addSubmission({ name: 'x', countryCode, patterns });
  return { store, a, add };
}

test('phân tích: đã có, nằm trong dãy, mới; người khác đã gửi không tính chính bản gửi', () => {
  const { store, a, add } = setup();
  add(['0912000111']);
  add(['0912000111', '0241234xxxx']);
  const id = add(['02499990000', '02412345678', '0912000111', '0988777666']);
  const r = analyzePatterns(store, { countryCode: 'VN', patterns: store.getSubmission(id).patterns, excludeBatch: id });
  const item = Object.fromEntries(r.items.map((x) => [x.pattern, x]));

  assert.equal(item['02499990000'].status, 'exists');
  assert.deepEqual(item['02499990000'].inLists, [{ id: a.id, name: 'Máy bàn', by: null }]);
  assert.equal(item['02412345678'].status, 'covered');
  assert.deepEqual(item['02412345678'].inLists, [{ id: a.id, name: 'Máy bàn', by: '0241234xxxx' }]);
  // Người gửi dãy 0241234xxxx cũng được tính cho số nằm trong dãy.
  assert.equal(item['02412345678'].others, 1);
  assert.equal(item['02412345678'].exact, 0);

  assert.equal(item['0912000111'].status, 'new');
  assert.equal(item['0912000111'].others, 2);
  assert.equal(item['0912000111'].exact, 2);
  assert.equal(item['0988777666'].status, 'new');
  assert.equal(item['0988777666'].others, 0);
  assert.equal(item['0988777666'].range, null);
  assert.deepEqual(r.ranges, []);

  // Không loại bản gửi nào thì chính nó cũng được đếm.
  const all = analyzePatterns(store, { countryCode: 'VN', patterns: ['0988777666'] });
  assert.equal(all.items[0].others, 1);
  // Khác nước thì không dính gì tới nhau.
  assert.equal(analyzePatterns(store, { countryCode: 'US', patterns: ['02499990000'] }).items[0].status, 'new');
});

test('gợi ý dãy: số mới cùng đầu với số đã có trong danh sách và số người khác gửi', () => {
  const { store, a, add } = setup();
  add(['02873003333']);
  const id = add(['02873004444', '0977000001']);
  const r = analyzePatterns(store, { countryCode: 'VN', patterns: store.getSubmission(id).patterns, excludeBatch: id });
  const item = Object.fromEntries(r.items.map((x) => [x.pattern, x]));
  // 4 số cùng đầu 0287300: 2 trong danh sách, 1 người khác gửi, 1 của bản gửi này.
  assert.equal(item['02873004444'].range, '0287300xxxx');
  assert.equal(item['0977000001'].range, null);
  assert.equal(r.ranges.length, 1);
  const g = r.ranges[0];
  assert.equal(g.pattern, '0287300xxxx');
  assert.equal(g.numberCount, 10000);
  assert.equal(g.people, 1);
  assert.deepEqual(g.members.map((m) => m.number), ['02873001111', '02873002222', '02873003333', '02873004444']);
  assert.deepEqual(g.members.map((m) => m.mine), [false, false, false, true]);
  assert.deepEqual(g.newNumbers, ['02873004444']);
  assert.deepEqual(g.lists, [{ id: a.id, name: 'Máy bàn', count: 2 }]);
});

test('gợi ý dãy: thu hẹp về đúng phần đầu chung; quá ít số cùng đầu thì không gợi ý', () => {
  const { store, add } = setup();
  // Ba số chỉ khác 2 chữ số cuối: gợi ý dãy 100 số, không nở ra 10.000 số.
  const id = add(['02855512301', '02855512345', '02855512399']);
  const r = analyzePatterns(store, { countryCode: 'VN', patterns: store.getSubmission(id).patterns, excludeBatch: id });
  assert.deepEqual(r.ranges.map((g) => g.pattern), ['028555123xx']);
  assert.deepEqual(r.ranges[0].newNumbers, ['02855512301', '02855512345', '02855512399']);
  // Hai số cùng đầu là chưa đủ.
  const two = analyzePatterns(store, { countryCode: 'VN', patterns: ['02866600001', '02866600002'] });
  assert.deepEqual(two.ranges, []);
});

test('tổng quan: chỉ giữ dãy gợi ý và dòng lẻ từ 2 người gửi, phần còn lại chỉ đếm', () => {
  const { store, add } = setup();
  add(['0912000111', '02499990000']); // một dòng mới, một dòng đã có
  add(['0912000111']);
  add(['0933000000']); // mới một người gửi
  add(['02855512301', '02855512345', '02855512399']);
  const [vn] = overview(store);
  assert.equal(vn.countryCode, 'VN');
  assert.deepEqual(vn.ranges.map((g) => g.pattern), ['028555123xx']);
  assert.deepEqual(vn.singles.map((i) => [i.pattern, i.others]), [['0912000111', 2]]);
  assert.equal(vn.covered, 1);
  assert.equal(vn.quiet, 1);
});
