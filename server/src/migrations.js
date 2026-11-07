// Bước sửa dữ liệu chạy đúng một lần khi khởi động (ghi trong bảng migrations).
// Dùng cho thay đổi dữ liệu trên máy chủ thật mà cần tái lập được; chạy xong thì quản trị sửa tiếp trên web
// mà không bị ghi đè ở lần khởi động sau.
import { cleanPatterns, numberLimitError } from './patterns.js';

export const VPBANK = {
  id: 'vn-vpbank',
  name: 'VPBank',
  countryCode: 'VN',
  // Dạng nội địa. Tổng nở ra 3.101.000 số: 1.000 + 100.000 + 3 × 1.000.000.
  patterns: ['0248900xxx', '02xx8900xxx', '02xx889xxxx', '02x899xxxxx', '02xx899xxxx'],
};

/** Tạo danh sách, hoặc cập nhật danh sách cùng nước trùng tên/mã (giữ nguyên mã cũ, version tăng nếu dãy đổi). */
export function upsertList(store, { id, name, countryCode, patterns }) {
  const { valid, invalid } = cleanPatterns(patterns);
  if (invalid.length) throw new Error(`${name}: dãy không hợp lệ ${invalid.map((i) => i.input).join(', ')}`);
  const err = numberLimitError(valid);
  if (err) throw new Error(`${name}: ${err}`);
  const cur = store.getList(id) ?? store.findListByName(countryCode, name);
  if (cur) return store.updateList(cur.id, { name, patterns: valid, hidden: false });
  return store.createList({ id, name, countryCode, patterns: valid });
}

export const MIGRATIONS = [
  { id: '2026-11-07-vpbank', run: (store) => upsertList(store, VPBANK) },
];

export function runMigrations(store, log = console.log) {
  for (const m of MIGRATIONS) {
    if (store.runOnce(m.id, () => m.run(store))) log(`Đã chạy bước sửa dữ liệu ${m.id}.`);
  }
}
