import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { NO_EVENTS } from './moderation.js';
import { cleanPatterns, numberCount, numberLimitError, MAX_NUMBERS_PER_LIST, MAX_PATTERNS_PER_LIST } from './patterns.js';

export const COUNTRY_RE = /^[A-Z]{2}$/;
const MAX_NAME = 80;

export function cleanName(name) {
  return typeof name === 'string' ? name.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME) : '';
}

/** API công khai cho app: /api/v1 */
export function apiRoutes(store, { maxPending = 5000, events = NO_EVENTS } = {}) {
  const api = new Hono();

  api.get('/lists', (c) => {
    const country = String(c.req.query('country') ?? '').toUpperCase();
    if (!COUNTRY_RE.test(country)) {
      return c.json({ error: 'Cần tham số country là mã nước 2 chữ, ví dụ VN.' }, 400);
    }
    c.header('Cache-Control', 'public, max-age=60');
    return c.json(store.publicLists(country));
  });

  api.get('/lists/:id', (c) => {
    const list = store.getList(c.req.param('id'));
    // Danh sách vượt giới hạn (dữ liệu cũ) cũng không cho tải, để app không bị quá tải.
    if (!list || list.hidden || list.numberCount > MAX_NUMBERS_PER_LIST) {
      return c.json({ error: 'Không có danh sách này.' }, 404);
    }
    // ?preview=1: app chỉ mở xem các dãy bên trong (ví dụ để phân biệt danh sách trùng tên), không tính lượt tải.
    if (c.req.query('preview') !== '1') {
      store.countDownload(list.id);
      events.listDownloaded({ ...list, userCount: list.userCount + 1 });
    }
    return c.json({
      id: list.id,
      name: list.name,
      countryCode: list.countryCode,
      version: list.version,
      patterns: list.patterns,
      updatedAt: list.updatedAt,
    });
  });

  api.post(
    '/submissions',
    bodyLimit({ maxSize: 128 * 1024, onError: (c) => c.json({ error: 'Nội dung quá lớn.' }, 413) }),
    async (c) => {
      let body;
      try {
        body = await c.req.json();
      } catch {
        return c.json({ error: 'Cần JSON.' }, 400);
      }
      // appVersion được nhận nhưng không lưu.
      const name = cleanName(body?.name);
      const countryCode = String(body?.countryCode ?? '').toUpperCase();
      const raw = body?.patterns;
      if (!name) return c.json({ error: 'Thiếu tên danh sách.' }, 422);
      if (!COUNTRY_RE.test(countryCode)) return c.json({ error: 'countryCode phải là mã nước 2 chữ.' }, 422);
      if (!Array.isArray(raw) || raw.length === 0) return c.json({ error: 'Thiếu dãy số.' }, 422);
      if (raw.length > MAX_PATTERNS_PER_LIST) {
        return c.json({ error: `Tối đa ${MAX_PATTERNS_PER_LIST} dãy số mỗi lần gửi.` }, 422);
      }
      const { valid, invalid } = cleanPatterns(raw);
      if (valid.length === 0) return c.json({ error: 'Không có dãy số hợp lệ.', invalid }, 422);
      const limitErr = numberLimitError(valid);
      if (limitErr) {
        return c.json(
          { error: limitErr, code: 'too_many_numbers', numberCount: numberCount(valid), maxNumberCount: MAX_NUMBERS_PER_LIST },
          422,
        );
      }
      if (store.countPending() >= maxPending) {
        return c.json({ error: 'Hàng chờ đang đầy, hãy thử lại sau.' }, 503);
      }
      const added = store.addSubmission({ name, countryCode, patterns: valid });
      if (added) events.submissionAdded(store.getSubmission(added));
      return c.json({ status: 'pending', duplicate: !added, accepted: valid.length, rejected: invalid.length }, 202);
    },
  );

  api.notFound((c) => c.json({ error: 'Không có đường dẫn này.' }, 404));
  return api;
}
