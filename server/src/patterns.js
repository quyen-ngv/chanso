// Dãy số: chuỗi chữ số và `x` (x = một chữ số bất kỳ), dạng nội địa như người dùng gõ.
// Cùng luật với app (Sources/Shared/BlockPattern.swift): tối đa 7 chữ x (bản app cũ chỉ nhận 6).

export const MIN_LENGTH = 6;
export const MAX_LENGTH = 13;
export const MAX_WILDCARDS = 7;
export const MAX_PATTERNS_PER_LIST = 2000;
// Tổng số mà một danh sách nở ra (mỗi chữ x nhân 10). App Chanso giới hạn tổng mọi danh sách chặn ở
// 100.000.000 (bản cũ: 10.000.000 và tự chặn tải nếu vượt), nên một danh sách không vượt mức đó.
// Đo trên iPhone (iOS 27.2): 10 triệu số nạp xong sau khoảng 82 giây; 100 triệu chưa đo.
export const MAX_NUMBERS_PER_LIST = 100_000_000;

/** Bỏ khoảng trắng, dấu chấm, gạch; đổi X/*\/#/? thành x. Không bỏ dấu + (dạng quốc tế bị từ chối). */
export function normalizePattern(input) {
  if (typeof input !== 'string') return '';
  return input
    .toLowerCase()
    .replace(/[\s.\-()]/g, '')
    .replace(/[*#?]/g, 'x');
}

/** Trả về null nếu hợp lệ, ngược lại là lý do (tiếng Việt). */
export function patternError(p) {
  if (!p) return 'trống';
  if (!/^[0-9x]+$/.test(p)) return 'chỉ được có chữ số và x';
  if (p.length < MIN_LENGTH || p.length > MAX_LENGTH) return `dài ${MIN_LENGTH}–${MAX_LENGTH} ký tự`;
  if (wildcards(p) > MAX_WILDCARDS) return `tối đa ${MAX_WILDCARDS} chữ x`;
  return null;
}

export function wildcards(p) {
  let n = 0;
  for (const c of p) if (c === 'x') n++;
  return n;
}

/**
 * Tổng số nở ra: cộng 10^(số chữ x) của từng dãy. Không trừ phần trùng nhau giữa các dãy,
 * nên là cận trên của số app thực sự nạp (an toàn để so với giới hạn của iPhone).
 */
export function numberCount(patterns) {
  return patterns.reduce((sum, p) => sum + 10 ** wildcards(p), 0);
}

/** Trả về null nếu tổng số nở ra trong giới hạn, ngược lại là câu báo lỗi (tiếng Việt). */
export function numberLimitError(patterns) {
  const n = numberCount(patterns);
  if (n <= MAX_NUMBERS_PER_LIST) return null;
  const f = (x) => x.toLocaleString('vi-VN');
  return `Danh sách nở ra ${f(n)} số, vượt giới hạn ${f(MAX_NUMBERS_PER_LIST)} số. Hãy bớt dãy hoặc bớt chữ x (mỗi chữ x nhân 10 số).`;
}

/**
 * Chuẩn hoá, bỏ trùng, sắp xếp. Trả về { valid, invalid: [{ input, reason }] }.
 */
export function cleanPatterns(list) {
  const seen = new Set();
  const invalid = [];
  for (const input of list) {
    const p = normalizePattern(input);
    const reason = patternError(p);
    if (reason) invalid.push({ input: String(input), reason });
    else seen.add(p);
  }
  return { valid: [...seen].sort(), invalid };
}

/** Tách văn bản trong ô nhập của trang quản trị (mỗi dòng hoặc dấu phẩy một dãy). */
export function splitPatternText(text) {
  return String(text ?? '')
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Mô tả ngắn số dãy / số trong một bản gửi, tách số lẻ (không có x) với dãy có x:
 * "1 số", "3 dãy · 30.000 số", "2 dãy + 3 số · tổng 20.003 số".
 */
export function describeCounts(patterns) {
  const f = (x) => x.toLocaleString('vi-VN');
  const ranges = patterns.filter((p) => p.includes('x')).length;
  const singles = patterns.length - ranges;
  const total = numberCount(patterns);
  if (!ranges) return `${f(singles)} số`;
  if (!singles) return `${f(ranges)} dãy · ${f(total)} số`;
  return `${f(ranges)} dãy + ${f(singles)} số · tổng ${f(total)} số`;
}

/** Dãy `a` chứa trọn dãy `b` (khác nhau): cùng độ dài, mỗi vị trí của `a` là x hoặc trùng ký tự của `b`. */
export function covers(a, b) {
  if (a === b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== 'x' && a[i] !== b[i]) return false;
  return true;
}

/**
 * Bỏ trùng và bỏ dãy nằm trọn trong dãy khác (vd. 02738891234 nằm trong 0273889xxxx).
 * Hai dãy chỉ chồng một phần thì giữ cả hai. Trả về { kept (đã sắp xếp), dropped: [{ pattern, by }] }.
 */
export function compactPatterns(patterns) {
  const uniq = [...new Set(patterns)];
  // Dãy nhiều x hơn xét trước: dãy chứa luôn có nhiều x hơn dãy bị chứa.
  uniq.sort((a, b) => wildcards(b) - wildcards(a) || (a < b ? -1 : a > b ? 1 : 0));
  const byLength = new Map();
  const kept = [];
  const dropped = [];
  for (const p of uniq) {
    const same = byLength.get(p.length);
    const by = same?.find((k) => covers(k, p));
    if (by) {
      dropped.push({ pattern: p, by });
    } else {
      kept.push(p);
      if (same) same.push(p);
      else byLength.set(p.length, [p]);
    }
  }
  const byPattern = (x, y) => (x.pattern < y.pattern ? -1 : 1);
  return { kept: kept.sort(), dropped: dropped.sort(byPattern) };
}
