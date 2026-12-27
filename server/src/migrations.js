// Bước sửa dữ liệu chạy đúng một lần khi khởi động (ghi trong bảng migrations).
// Dùng cho thay đổi dữ liệu trên máy chủ thật mà cần tái lập được; chạy xong thì quản trị sửa tiếp trên web
// mà không bị ghi đè ở lần khởi động sau.
import { cleanPatterns, numberLimitError } from './patterns.js';
import { OFFICIAL_RANGES } from './official.js';

export const VPBANK = {
  name: 'VPBank',
  countryCode: 'VN',
  // Dạng nội địa. Tổng nở ra 3.101.000 số: 1.000 + 100.000 + 3 × 1.000.000.
  patterns: ['0248900xxx', '02xx8900xxx', '02xx889xxxx', '02x899xxxxx', '02xx899xxxx'],
};

/** Tạo danh sách, hoặc cập nhật danh sách cùng nước trùng tên (tạo trước nhất; giữ mã, version tăng nếu dãy đổi). */
export function upsertList(store, { name, countryCode, patterns, tags, sources }) {
  const { valid, invalid } = cleanPatterns(patterns);
  if (invalid.length) throw new Error(`${name}: dãy không hợp lệ ${invalid.map((i) => i.input).join(', ')}`);
  const err = numberLimitError(valid);
  if (err) throw new Error(`${name}: ${err}`);
  const cur = store.findListByName(countryCode, name);
  if (cur) return store.updateList(cur.id, { name, patterns: valid, hidden: false, tags, sources });
  return store.createList({ name, countryCode, patterns: valid, tags, sources });
}

export const MIGRATIONS = [
  { id: '2026-11-07-vpbank', run: (store) => upsertList(store, VPBANK) },
  // Mã danh sách thành số tăng dần ("1", "2", …); bản đầu dùng mã chữ như "vn-telesale-ha-noi".
  // App đã tải danh sách theo mã cũ sẽ không nhận cập nhật cho tới khi tải lại.
  {
    id: '2026-11-07-numeric-ids',
    run: (store, log) => {
      for (const [from, to] of store.renumberListIds()) log(`Đổi mã danh sách ${from} -> ${to}.`);
    },
  },
  // Đầu số mà cơ quan quản lý viễn thông từng nước dành riêng cho cuộc gọi quảng cáo (src/official.js).
  {
    id: '2026-12-27-official-ranges',
    run: (store) => {
      for (const list of OFFICIAL_RANGES) upsertList(store, list);
    },
  },
];

export function runMigrations(store, log = console.log) {
  for (const m of MIGRATIONS) {
    if (store.runOnce(m.id, () => m.run(store, log))) log(`Đã chạy bước sửa dữ liệu ${m.id}.`);
  }
}
