// Dãy số: chuỗi chữ số và `x` (x = một chữ số bất kỳ), dạng nội địa như người dùng gõ.
// Cùng luật với app (Sources/Shared/BlockPattern.swift): tối đa 6 chữ x.

export const MIN_LENGTH = 6;
export const MAX_LENGTH = 13;
export const MAX_WILDCARDS = 6;
export const MAX_PATTERNS_PER_LIST = 2000;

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

/** Số lượng số điện thoại mà các dãy đại diện (không trừ phần trùng nhau giữa các dãy). */
export function numberCount(patterns) {
  return patterns.reduce((sum, p) => sum + 10 ** wildcards(p), 0);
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
