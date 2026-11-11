// Dữ liệu mẫu cho Việt Nam, nạp khi cơ sở dữ liệu còn trống (tắt bằng SEED=false).
// Đây là ví dụ để thử app; quản trị viên nên rà lại trước khi mở cho người dùng thật.
// Mỗi danh sách mẫu nở ra vài trăm nghìn số (mỗi dãy 5 chữ x = 100.000 số), dưới xa MAX_NUMBERS_PER_LIST,
// để người dùng còn chỗ cho danh sách khác trong giới hạn tổng số của app (100.000.000 ở bản app mới, 10.000.000 ở bản cũ).
import { cleanPatterns, numberLimitError } from './patterns.js';

export const SAMPLE_LISTS = [
  {
    name: 'Telesale Hà Nội',
    countryCode: 'VN',
    patterns: ['024221xxxxx', '024399xxxxx', '024712xxxxx', '024730xxxxx'], // 400.000 số
    // Bản mẫu đầu tiên (5.000.000 số, chiếm gần hết giới hạn của app): nếu còn nguyên thì được thay.
    previous: ['02412xxxxxx', '02422xxxxxx', '02471xxxxxx', '02473xxxxxx', '02499xxxxxx'],
  },
  {
    name: 'Telesale TP.HCM',
    countryCode: 'VN',
    patterns: ['028710xxxxx', '028730xxxxx', '028999xxxxx'], // 300.000 số
    previous: ['02822xxxxxx', '02871xxxxxx', '02873xxxxxx', '02899xxxxxx'],
  },
  {
    name: 'Đầu số 1900, 024, 028',
    countryCode: 'VN',
    patterns: ['1900xxxx', '19001xxxxx', '19006xxxxx', '024700xxxxx', '028700xxxxx'], // 410.000 số
    previous: ['1900xxxx', '1900xxxxxx', '02470xxxxxx', '02870xxxxxx'],
  },
];

for (const l of SAMPLE_LISTS) {
  const err = numberLimitError(l.patterns);
  if (err) throw new Error(`Mẫu ${l.name}: ${err}`);
}

const clean = (patterns) => cleanPatterns(patterns).valid;

export function seedIfEmpty(store, log = console.log) {
  if (store.countLists() > 0) return 0;
  store.tx(() => {
    for (const { previous, ...l } of SAMPLE_LISTS) {
      // Mã số tự cấp ("1", "2", …).
      store.createList({ ...l, patterns: clean(l.patterns) });
    }
  });
  log(`Đã nạp ${SAMPLE_LISTS.length} danh sách mẫu cho VN.`);
  return SAMPLE_LISTS.length;
}

/**
 * Thay bản mẫu cũ bằng bản mới, chỉ khi dãy số còn đúng như bản cũ (quản trị chưa sửa).
 * Gọi mỗi lần khởi động; chạy lại không đổi gì. Phiên bản tăng 1 để app biết có bản mới.
 */
export function upgradeSamples(store, log = console.log) {
  let n = 0;
  for (const s of SAMPLE_LISTS) {
    const cur = store.findListByName(s.countryCode, s.name);
    if (!cur || JSON.stringify(cur.patterns) !== JSON.stringify(clean(s.previous))) continue;
    store.updateList(cur.id, { patterns: clean(s.patterns) });
    n++;
  }
  if (n) log(`Đã cập nhật ${n} danh sách mẫu cho đúng giới hạn số.`);
  return n;
}
