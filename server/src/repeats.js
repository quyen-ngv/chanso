// Thống kê số/dãy được từ 2 người trở lên gửi (xem bảng reports trong db.js). Một máy đã xác thực App Attest
// tính là một người dù gửi nhiều lần; bản gửi chưa xác thực (app cũ, simulator) thì mỗi lần gửi tính là một người.
// Tính cả dãy lồng nhau: người gửi 0273889xxxx và người gửi 02738890677 cùng được tính cho cả hai dòng,
// vì số này nằm trong dãy kia. Hai dãy chỉ chồng một phần thì không tính cho nhau.
import { covers } from './patterns.js';

/** Mã "một người": máy đã xác thực App Attest tính theo máy, bản gửi chưa xác thực tính theo lần gửi. */
const personOf = (r) => (r.device ? 'd:' + r.device : 'b:' + r.batch);

/**
 * Gom dòng thống kê theo nước rồi theo dãy:
 * Map(country → Map(pattern → { people:Set, devices:Set, scanDevices:Set, lastOn })).
 */
function group(rows) {
  const byCountry = new Map();
  for (const r of rows) {
    let m = byCountry.get(r.countryCode);
    if (!m) byCountry.set(r.countryCode, (m = new Map()));
    let g = m.get(r.pattern);
    if (!g) m.set(r.pattern, (g = { people: new Set(), devices: new Set(), scanDevices: new Set(), lastOn: r.reportedOn }));
    g.people.add(personOf(r));
    if (r.device) {
      g.devices.add(r.device);
      if (r.origin === 'scan') g.scanDevices.add(r.device);
    }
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

/** Dãy q được tính cho p: trùng, chứa trọn hoặc nằm trọn trong p (cùng độ dài). */
const related = (q, p) => q.length === p.length && (q === p || covers(q, p) || covers(p, q));

/** Gộp các tập của mọi dãy liên quan tới `patterns` vào acc ({ people, devices, scanDevices }). */
function collect(groups, patterns, acc = { people: new Set(), devices: new Set(), scanDevices: new Set(), lastOn: '' }) {
  for (const [q, g] of groups) {
    if (!patterns.some((p) => related(q, p))) continue;
    for (const x of g.people) acc.people.add(x);
    for (const x of g.devices) acc.devices.add(x);
    for (const x of g.scanDevices) acc.scanDevices.add(x);
    if (g.lastOn > acc.lastOn) acc.lastOn = g.lastOn;
  }
  return acc;
}

const counts = (acc) => ({ reporters: acc.people.size, verified: acc.devices.size, scans: acc.scanDevices.size });

function supportOf(groups, p) {
  const acc = collect(groups, [p]);
  return { people: acc.people.size, exact: groups.get(p)?.people.size ?? 0, lastOn: acc.lastOn };
}

/**
 * Huy hiệu xác minh cho các danh sách (cùng nước hoặc khác nước đều được):
 * Map(listId → { reporters, verified, scans, patternStats: { dãy: { reporters, verified, scans } } }).
 * reporters: số người đã gửi; verified: số máy khác nhau đã xác thực App Attest; scans: số máy đó gửi từ ảnh chụp.
 * patternStats chỉ có dãy có người gửi.
 */
export function listStats(store, lists) {
  const byCountry = new Map();
  const groupsOf = (cc) => {
    if (!byCountry.has(cc)) byCountry.set(cc, group(store.reports(cc)).get(cc) ?? new Map());
    return byCountry.get(cc);
  };
  const out = new Map();
  for (const l of lists) {
    const groups = groupsOf(l.countryCode);
    const patternStats = {};
    for (const p of l.patterns) {
      const c = counts(collect(groups, [p]));
      if (c.reporters) patternStats[p] = c;
    }
    out.set(l.id, { ...counts(collect(groups, l.patterns)), patternStats });
  }
  return out;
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
