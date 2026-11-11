// Tag phân loại danh sách. Bộ cố định, cùng mã với app (CommunityTag); chữ hiển thị trong app do app dịch.
export const TAGS = [
  ['telesale', 'Telesale'],
  ['loan', 'Vay / Tín dụng'],
  ['insurance', 'Bảo hiểm'],
  ['real_estate', 'Bất động sản'],
  ['debt', 'Đòi nợ'],
  ['scam', 'Lừa đảo'],
  ['bank', 'Ngân hàng'],
  ['other', 'Khác'],
];
const KNOWN = new Map(TAGS);

export const tagLabel = (t) => KNOWN.get(t) ?? t;

/** Giữ tag đã biết, bỏ trùng, theo thứ tự của TAGS. Không phải mảng thì trả []. */
export function cleanTags(input) {
  const list = Array.isArray(input) ? input : typeof input === 'string' ? [input] : [];
  const set = new Set(list.map((t) => String(t).trim().toLowerCase()));
  return TAGS.map(([k]) => k).filter((k) => set.has(k));
}

/** Nguồn trên internet do quản trị viên nhập: mỗi dòng "url" hoặc "tiêu đề | url". Chỉ nhận http(s). */
export function parseSources(text) {
  const out = [];
  for (const line of String(text ?? '').split(/\r?\n/)) {
    const s = line.trim();
    if (!s) continue;
    const bar = s.lastIndexOf('|');
    const title = bar >= 0 ? s.slice(0, bar).trim() : '';
    const raw = (bar >= 0 ? s.slice(bar + 1) : s).trim();
    let url;
    try {
      url = new URL(raw);
    } catch {
      return { error: `Nguồn không phải đường dẫn: ${s}` };
    }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return { error: `Nguồn phải là http(s): ${s}` };
    out.push({ title: (title || url.hostname).slice(0, 120), url: url.href });
    if (out.length > 20) return { error: 'Tối đa 20 nguồn.' };
  }
  return { sources: out };
}

export const sourcesText = (sources) => sources.map((s) => `${s.title} | ${s.url}`).join('\n');

/** Nguồn mỗi dãy app gửi lên: "scan" (từ ảnh chụp), "manual", "community". */
export const ORIGINS = new Set(['scan', 'manual', 'community']);
