// Phân tích số/dãy cho quản trị viên (tab Số trùng của Mini App). Với mỗi số hoặc dãy, trả lời:
// - đã có trong danh sách nào chưa (trùng hẳn, hay nằm trong dãy nào của danh sách nào);
// - trước đó đã có ai gửi chưa (không tính chính bản gửi đang xét);
// - nên thêm riêng số đó, hay thêm cả một dãy vì nhiều số cùng đầu đã được gửi hoặc đã có trong danh sách.
import { covers, wildcards } from './patterns.js';

/** Mã "một người", cùng cách tính với repeats.js: máy đã xác thực tính theo máy, chưa xác thực tính theo lần gửi. */
const personOf = (r) => (r.device ? 'd:' + r.device : 'b:' + r.batch);
const related = (q, p) => q.length === p.length && (q === p || covers(q, p) || covers(p, q));

/** Gợi ý dãy rộng nhất 4 chữ x (10.000 số). Cần ít nhất chừng này số khác nhau cùng đầu mới gợi ý. */
const RANGE_MIN = { 2: 3, 3: 3, 4: 4 };
const MAX_RANGE_WILDCARDS = 4;
const MIN_RANGE_WILDCARDS = 2;

/** Tiền tố chung dài nhất của các chuỗi cùng độ dài. */
function commonPrefix(items) {
  let n = items[0].length;
  for (const s of items) {
    let i = 0;
    while (i < n && s[i] === items[0][i]) i++;
    n = i;
  }
  return items[0].slice(0, n);
}

/**
 * Phân tích `patterns` (đã chuẩn hoá) của một nước.
 * excludeBatch: mã bản gửi đang xét, để "người khác đã gửi" không tính chính nó.
 * Trả về {
 *   items:  [{ pattern, status: exists|covered|new, inLists: [{ id, name, by }], others, exact, lastOn, range }],
 *   ranges: [{ pattern, numberCount, people, members: [{ number, mine, others, inLists }], newNumbers, lists }],
 * }
 * - status exists: có đúng dòng này trong một danh sách; covered: nằm trong dãy `by` của danh sách; new: chưa có ở đâu.
 * - others: số người khác đã gửi dòng này (tính cả dãy chứa nó hoặc nằm trong nó); exact: số người gửi y hệt.
 * - range: dãy gợi ý chứa số này (chỉ với số lẻ chưa có trong danh sách nào), hoặc null.
 * - ranges[].newNumbers: các số của `patterns` nằm trong dãy mà chưa có trong danh sách nào.
 * - ranges[].lists: danh sách đã chứa sẵn số cùng đầu, nhiều số nhất trước, để gợi ý nơi thêm dãy vào.
 */
export function analyzePatterns(store, { countryCode, patterns, excludeBatch = null }) {
  const lists = store.allLists().filter((l) => l.countryCode === countryCode);
  const rows = store.reports(countryCode);
  const byLength = new Map();
  for (const l of lists) {
    for (const q of l.patterns) {
      let a = byLength.get(q.length);
      if (!a) byLength.set(q.length, (a = []));
      a.push({ q, list: l });
    }
  }
  const memo = new Map();
  /** Danh sách chứa p: mỗi danh sách một dòng, ưu tiên dòng trùng hẳn. */
  const listsOf = (p) => {
    if (memo.has(p)) return memo.get(p);
    const found = new Map();
    for (const { q, list } of byLength.get(p.length) ?? []) {
      if (q === p) found.set(list.id, { id: list.id, name: list.name, by: null });
      else if (covers(q, p) && !found.has(list.id)) found.set(list.id, { id: list.id, name: list.name, by: q });
    }
    const out = [...found.values()];
    memo.set(p, out);
    return out;
  };

  // Người đã gửi từng dòng, tách riêng phần của bản gửi đang xét.
  const reported = new Map();
  for (const r of rows) {
    let g = reported.get(r.pattern);
    if (!g) reported.set(r.pattern, (g = { others: new Set(), mine: false, lastOn: '' }));
    if (excludeBatch != null && r.batch === excludeBatch) g.mine = true;
    else {
      g.others.add(personOf(r));
      if (r.reportedOn > g.lastOn) g.lastOn = r.reportedOn;
    }
  }
  const reportedByLength = new Map();
  for (const [q, g] of reported) {
    let a = reportedByLength.get(q.length);
    if (!a) reportedByLength.set(q.length, (a = []));
    a.push([q, g]);
  }
  const othersOf = (p) => {
    const people = new Set();
    let lastOn = '';
    for (const [q, g] of reportedByLength.get(p.length) ?? []) {
      if (!g.others.size || !related(q, p)) continue;
      for (const x of g.others) people.add(x);
      if (g.lastOn > lastOn) lastOn = g.lastOn;
    }
    return { others: people.size, exact: reported.get(p)?.others.size ?? 0, lastOn };
  };

  const wanted = [...new Set(patterns)];
  const mine = new Set(wanted);
  const items = wanted.map((p) => {
    const inLists = listsOf(p);
    const status = !inLists.length ? 'new' : inLists.some((l) => !l.by) ? 'exists' : 'covered';
    return { pattern: p, status, inLists, ...othersOf(p), range: null };
  });

  // Mọi số lẻ đã biết ở nước này: của `patterns`, của các bản gửi, và số lẻ nằm sẵn trong danh sách.
  const numbers = new Set();
  const isNumber = (p) => !p.includes('x');
  for (const p of wanted) if (isNumber(p)) numbers.add(p);
  for (const q of reported.keys()) if (isNumber(q)) numbers.add(q);
  for (const l of lists) for (const q of l.patterns) if (isNumber(q)) numbers.add(q);
  const byPrefix = new Map();
  for (const n of numbers) {
    for (let k = MIN_RANGE_WILDCARDS; k <= MAX_RANGE_WILDCARDS && k < n.length; k++) {
      const key = n.length + ':' + n.slice(0, n.length - k);
      let a = byPrefix.get(key);
      if (!a) byPrefix.set(key, (a = []));
      a.push(n);
    }
  }

  const ranges = new Map();
  for (const item of items) {
    const p = item.pattern;
    if (item.status !== 'new' || !isNumber(p)) continue;
    // Nhóm rộng nhất đủ số cùng đầu, rồi thu hẹp về đúng phần đầu chung của cả nhóm.
    let group = null;
    for (let k = Math.min(MAX_RANGE_WILDCARDS, p.length - 1); k >= MIN_RANGE_WILDCARDS; k--) {
      const g = byPrefix.get(p.length + ':' + p.slice(0, p.length - k)) ?? [];
      if (g.length >= RANGE_MIN[k]) {
        group = g;
        break;
      }
    }
    if (!group) continue;
    const prefix = commonPrefix(group).slice(0, p.length - MIN_RANGE_WILDCARDS);
    const pattern = prefix + 'x'.repeat(p.length - prefix.length);
    // Dãy gợi ý đã nằm trong một danh sách thì số này lẽ ra đã là covered; còn lại mới gợi ý.
    item.range = pattern;
    if (!ranges.has(pattern)) ranges.set(pattern, group);
  }

  const rangeList = [...ranges].map(([pattern, group]) => {
    const people = new Set();
    const listHits = new Map();
    const members = group
      .slice()
      .sort()
      .map((n) => {
        const g = reported.get(n);
        if (g) for (const x of g.others) people.add(x);
        const inLists = listsOf(n);
        for (const l of inLists) listHits.set(l.id, { id: l.id, name: l.name, count: (listHits.get(l.id)?.count ?? 0) + 1 });
        return { number: n, mine: mine.has(n), others: g?.others.size ?? 0, inLists };
      });
    return {
      pattern,
      numberCount: 10 ** wildcards(pattern),
      people: people.size,
      members,
      newNumbers: members.filter((m) => m.mine && !m.inLists.length).map((m) => m.number),
      lists: [...listHits.values()].sort((a, b) => b.count - a.count),
    };
  });
  rangeList.sort((a, b) => b.members.length - a.members.length || (a.pattern < b.pattern ? -1 : 1));
  return { items, ranges: rangeList };
}

/**
 * Tổng quan cho tab Số trùng khi không xét bản gửi nào: mọi dòng đã được gửi mà chưa có trong danh sách.
 * Chỉ giữ dãy gợi ý và các dòng lẻ có từ `minPeople` người gửi; phần còn lại chỉ đếm.
 * Trả về [{ countryCode, ranges, singles, covered, quiet }] theo nước.
 */
export function overview(store, { minPeople = 2 } = {}) {
  const byCountry = new Map();
  for (const r of store.reports()) {
    let s = byCountry.get(r.countryCode);
    if (!s) byCountry.set(r.countryCode, (s = new Set()));
    s.add(r.pattern);
  }
  const out = [];
  for (const [countryCode, set] of [...byCountry].sort()) {
    const a = analyzePatterns(store, { countryCode, patterns: [...set] });
    const fresh = a.items.filter((i) => i.status === 'new');
    const singles = fresh.filter((i) => !i.range && i.others >= minPeople).sort((x, y) => y.others - x.others || (x.pattern < y.pattern ? -1 : 1));
    out.push({
      countryCode,
      ranges: a.ranges,
      singles,
      covered: a.items.length - fresh.length,
      quiet: fresh.filter((i) => !i.range && i.others < minPeople).length,
    });
  }
  return out;
}
