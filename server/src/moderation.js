// Xử lý hàng chờ và sửa danh sách, dùng chung cho trang /admin, nút trong tin nhắn Telegram và Mini App.
import { cleanPatterns, numberLimitError, splitPatternText } from './patterns.js';
import { cleanName } from './api.js';

/** Sự kiện để báo ra ngoài (Telegram). Mặc định không làm gì. */
export const NO_EVENTS = {
  submissionAdded() {},
  submissionResolved() {},
  submissionLater() {},
  listDownloaded() {},
};

function invalidMsg(invalid) {
  return 'Dãy không hợp lệ: ' + invalid.map((i) => `${i.input} (${i.reason})`).join(', ');
}

/**
 * Duyệt / gộp / từ chối một bản gửi.
 * input: { action: 'approve' | 'merge' | 'reject', name?, patterns?: string | string[], target? }
 * Thiếu name/patterns thì dùng đúng nội dung người dùng gửi (nút trong tin nhắn Telegram).
 * Trả về { ok: true, kind, list?, added?, message } hoặc { ok: false, error, status }.
 * Thành công thì bản gửi bị xoá khỏi hàng chờ và events.submissionResolved được gọi.
 */
export function resolveSubmission(store, id, input, { events = NO_EVENTS, by } = {}) {
  const sub = store.getSubmission(Number(id));
  if (!sub) return { ok: false, status: 404, error: 'Bản gửi không còn trong hàng chờ.' };
  const action = input?.action;
  const done = (out) => {
    events.submissionResolved(sub, { ...out, by });
    return { ok: true, ...out };
  };

  if (action === 'reject') {
    store.deleteSubmission(sub.id);
    return done({ kind: 'rejected', message: `Đã từ chối “${sub.name}”.` });
  }
  if (action !== 'approve' && action !== 'merge') return { ok: false, status: 400, error: 'Hành động không rõ.' };

  const name = input.name === undefined ? sub.name : cleanName(input.name);
  const raw =
    input.patterns === undefined
      ? sub.patterns
      : Array.isArray(input.patterns)
        ? input.patterns
        : splitPatternText(input.patterns);
  const { valid, invalid } = cleanPatterns(raw);
  if (invalid.length) return { ok: false, status: 422, error: invalidMsg(invalid) };
  if (!valid.length) return { ok: false, status: 422, error: 'Không còn dãy số nào.' };

  if (action === 'approve') {
    if (!name) return { ok: false, status: 422, error: 'Cần tên danh sách.' };
    const limitErr = numberLimitError(valid);
    if (limitErr) return { ok: false, status: 422, error: limitErr };
    const list = store.tx(() => {
      const l = store.createList({ name, countryCode: sub.countryCode, patterns: valid });
      store.deleteSubmission(sub.id);
      return l;
    });
    return done({ kind: 'approved', list, message: `Đã duyệt “${list.name}” (${list.countryCode}).` });
  }

  const target = store.getList(String(input.target ?? ''));
  if (!target || target.countryCode !== sub.countryCode) {
    return { ok: false, status: 422, error: 'Chọn danh sách cùng nước để gộp vào.' };
  }
  const limitErr = numberLimitError([...new Set([...target.patterns, ...valid])]);
  if (limitErr) return { ok: false, status: 422, error: `Gộp vào “${target.name}”: ${limitErr}` };
  const list = store.tx(() => {
    const l = store.mergeIntoList(target.id, valid);
    store.deleteSubmission(sub.id);
    return l;
  });
  const added = list.patternCount - target.patternCount;
  return done({
    kind: 'merged',
    list,
    added,
    message: `Đã gộp vào “${list.name}”: thêm ${added} dãy, phiên bản ${list.version}.`,
  });
}

/**
 * Lưu hoặc xoá một danh sách đã duyệt.
 * input: { action: 'save' | 'delete', name, patterns: string | string[], hidden: boolean }
 */
export function editList(store, id, input) {
  const list = store.getList(String(id));
  if (!list) return { ok: false, status: 404, error: 'Không có danh sách này.' };
  if (input?.action === 'delete') {
    store.deleteList(list.id);
    return { ok: true, deleted: true, message: `Đã xoá “${list.name}”.` };
  }
  const name = cleanName(input?.name);
  const raw = Array.isArray(input?.patterns) ? input.patterns : splitPatternText(input?.patterns);
  const { valid, invalid } = cleanPatterns(raw);
  if (!name) return { ok: false, status: 422, error: 'Cần tên danh sách.' };
  if (invalid.length) return { ok: false, status: 422, error: invalidMsg(invalid) };
  if (!valid.length) return { ok: false, status: 422, error: 'Danh sách cần ít nhất một dãy số.' };
  const limitErr = numberLimitError(valid);
  if (limitErr) return { ok: false, status: 422, error: limitErr };
  const updated = store.updateList(list.id, { name, patterns: valid, hidden: !!input.hidden });
  const message =
    updated.version !== list.version ? `Đã lưu, phiên bản ${updated.version}.` : 'Đã lưu (dãy số không đổi).';
  return { ok: true, list: updated, message };
}
