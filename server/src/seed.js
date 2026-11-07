// Dữ liệu mẫu cho Việt Nam, nạp khi cơ sở dữ liệu còn trống (tắt bằng SEED=false).
// Đây là ví dụ để thử app; quản trị viên nên rà lại trước khi mở cho người dùng thật.
import { cleanPatterns } from './patterns.js';

export const SAMPLE_LISTS = [
  {
    id: 'vn-telesale-ha-noi',
    name: 'Telesale Hà Nội',
    countryCode: 'VN',
    patterns: ['02412xxxxxx', '02422xxxxxx', '02471xxxxxx', '02473xxxxxx', '02499xxxxxx'],
  },
  {
    id: 'vn-telesale-tp-hcm',
    name: 'Telesale TP.HCM',
    countryCode: 'VN',
    patterns: ['02822xxxxxx', '02871xxxxxx', '02873xxxxxx', '02899xxxxxx'],
  },
  {
    id: 'vn-dau-so-1900-024-028',
    name: 'Đầu số 1900, 024, 028',
    countryCode: 'VN',
    patterns: ['1900xxxx', '1900xxxxxx', '02470xxxxxx', '02870xxxxxx'],
  },
];

export function seedIfEmpty(store, log = console.log) {
  if (store.countLists() > 0) return 0;
  store.tx(() => {
    for (const l of SAMPLE_LISTS) {
      store.createList({ ...l, patterns: cleanPatterns(l.patterns).valid });
    }
  });
  log(`Đã nạp ${SAMPLE_LISTS.length} danh sách mẫu cho VN.`);
  return SAMPLE_LISTS.length;
}
