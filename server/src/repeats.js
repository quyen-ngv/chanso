// Thống kê số/dãy được từ 2 người trở lên gửi (mỗi lần gửi tính là một người, xem bảng reports trong db.js).
// Tính cả dãy lồng nhau: người gửi 0273889xxxx và người gửi 02738890677 cùng được tính cho cả hai dòng,
// vì số này nằm trong dãy kia. Hai dãy chỉ chồng một phần thì không tính cho nhau.
import { covers } from './patterns.js';

/** Gom dòng thống kê theo nước rồi theo dãy: Map(country → Map(pattern → { batches:Set, exact, lastOn })). */
function group(rows) {
  const byCountry = new Map();
  for (const r of rows) {
    let m = byCountry.get(r.countryCode);
    if (!m) byCountry.set(r.countryCode, (m = new Map()));
    let g = m.get(r.pattern);
    if (!g) m.set(r.pattern, (g = { batches: new Set(), lastOn: r.reportedOn }));
    g.batches.add(r.batch);
    if (r.reportedOn > g.lastOn) g.lastOn = r.reportedOn;
  }
  return byCountry;
}

/** Danh sách cùng nước có dòng trùng hoặc chứa trọn `p`: [{ id, name }]. */
function listsContaining(lists, countryCode, p) {
  return lists
    .filter((l) => l.countryCode === countryCode && l.patterns.some((q) => q === p || covers(q, p)))
    .map((l) => ({ id: l.id, name: l.name }));
}

function supportOf(groups, p) {
  const people = new Set();
  let lastOn = '';
  for (const [q, g] of groups) {
    if (q.length !== p.length || !(q === p || covers(q, p) || covers(p, q))) continue;
    for (const b of g.batches) people.add(b);
    if (g.lastOn > lastOn) lastOn = g.lastOn;
  }
  return { people: people.size, exact: groups.get(p)?.batches.size ?? 0, lastOn };
}

/**
 * Số/dãy có từ `minPeople` người gửi trở lên.
 * opts.countryCode + opts.patterns: chỉ xét các dãy này (vd. của một bản gửi mới); thiếu thì xét mọi dãy đã gửi.
 * Trả về [{ pattern, countryCode, people, exact, lastOn, inLists }], nhiều người trước.
 */
export function repeatStats(store, { countryCode, patterns, minPeople = 2 } = {}) {
  const byCountry = group(store.reports(countryCode));
  const lists = store.allLists();
  const out = [];
  for (const [cc, groups] of byCountry) {
    for (const p of patterns ?? groups.keys()) {
      const s = supportOf(groups, p);
      if (s.people >= minPeople) out.push({ pattern: p, countryCode: cc, ...s, inLists: listsContaining(lists, cc, p) });
    }
  }
  return out.sort((a, b) => b.people - a.people || (a.pattern < b.pattern ? -1 : 1));
}
