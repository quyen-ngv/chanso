// Xử lý hàng chờ và sửa danh sách, dùng chung cho trang /admin, nút trong tin nhắn Telegram và Mini App.
import { cleanPatterns, compactPatterns, describeCounts, numberCount, numberLimitError, splitPatternText } from './patterns.js';
import { cleanName } from './api.js';
import { cleanTags, parseSources } from './tags.js';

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

const plural = (n) => n.toLocaleString('vi-VN');
const droppedNote = (covered, dup = 0) => {
  const parts = [];
  if (dup) parts.push(`${plural(dup)} dòng đã có`);
  if (covered) parts.push(`${plural(covered)} dòng nằm trong dãy khác`);
  return parts.length ? `, bỏ ${parts.join(' và ')}` : '';
};

/** Lấy dãy số từ input (thiếu thì dùng bản gửi), chuẩn hoá. Trả về { valid } hoặc { error }. */
function readPatterns(sub, input) {
  const raw =
    input.patterns === undefined
      ? sub.patterns
      : Array.isArray(input.patterns)
        ? input.patterns
        : splitPatternText(input.patterns);
  const { valid, invalid } = cleanPatterns(raw);
  if (invalid.length) return { error: { ok: false, status: 422, error: invalidMsg(invalid) } };
  if (!valid.length) return { error: { ok: false, status: 422, error: 'Không còn dãy số nào.' } };
  return { valid };
}

/**
 * Tính kết quả thêm các dãy `valid` vào danh sách `target`, chưa ghi gì.
 * - added: dòng mới có trong danh sách sau khi thêm.
 * - removed: dòng cũ của danh sách bị bỏ vì nằm trong một dãy mới thêm ({ pattern, by }).
 * - skipped: dòng thêm vào mà không được thêm, vì đã có y hệt (by: null) hoặc nằm trong dãy khác ({ pattern, by }).
 */
function planAdd(target, valid, verb = 'Thêm vào') {
  const before = new Set(target.patterns);
  const { kept, dropped } = compactPatterns([...target.patterns, ...valid]);
  const keptSet = new Set(kept);
  const coveredBy = new Map(dropped.map((d) => [d.pattern, d.by]));
  const added = kept.filter((p) => !before.has(p));
  const removed = dropped.filter((d) => before.has(d.pattern));
  // Dòng thêm vào đã có y hệt (giữ nguyên trong danh sách), hoặc mới mà nằm trong dãy khác.
  // Dòng cũ bị dãy mới chứa thì đã ở `removed`.
  const skipped = valid
    .filter((p) => (before.has(p) ? keptSet.has(p) : !keptSet.has(p)))
    .map((p) => ({ pattern: p, by: coveredBy.get(p) ?? null }));
  const limitError = numberLimitError(kept);
  return {
    ok: true,
    target,
    input: valid,
    after: kept,
    added,
    removed,
    skipped,
    changed: JSON.stringify(kept) !== JSON.stringify(target.patterns),
    limitError: limitError && `${verb} “${target.name}”: ${limitError}`,
  };
}

/** Kết quả xem trước gửi cho Mini App. */
function previewOf(plan) {
  const { target, after } = plan;
  return {
    ok: true,
    target: {
      id: target.id,
      name: target.name,
      version: target.version,
      patternCount: target.patternCount,
      numberCount: target.numberCount,
      counts: describeCounts(target.patterns),
    },
    after: {
      patterns: after,
      patternCount: after.length,
      numberCount: numberCount(after),
      counts: describeCounts(after),
      version: target.version + (plan.changed ? 1 : 0),
    },
    submitted: plan.input,
    added: plan.added,
    removed: plan.removed,
    skipped: plan.skipped,
    changed: plan.changed,
    limitError: plan.limitError,
  };
}

/** Gộp bản gửi vào một danh sách cùng nước: kế hoạch hoặc { ok: false, status, error }. */
function planMerge(store, sub, input) {
  const read = readPatterns(sub, input);
  if (read.error) return read.error;
  const target = store.getList(String(input.target ?? ''));
  if (!target || target.countryCode !== sub.countryCode) {
    return { ok: false, status: 422, error: 'Chọn danh sách cùng nước để gộp vào.' };
  }
  return planAdd(target, read.valid, 'Gộp vào');
}

/**
 * Xem trước khi gộp: danh sách sau khi gộp và những dòng thêm / bỏ. Không ghi gì.
 * input: { target, patterns? }
 */
export function previewMerge(store, id, input) {
  const sub = store.getSubmission(Number(id));
  if (!sub) return { ok: false, status: 404, error: 'Bản gửi không còn trong hàng chờ.' };
  const plan = planMerge(store, sub, input ?? {});
  return plan.ok ? previewOf(plan) : plan;
}

/** Thêm dãy (vd. số được nhiều người gửi) thẳng vào danh sách: kế hoạch hoặc { ok: false, status, error }. */
function planAddToList(store, listId, input) {
  const target = store.getList(String(listId));
  if (!target) return { ok: false, status: 404, error: 'Không có danh sách này.' };
  if (input?.countryCode && input.countryCode !== target.countryCode) {
    return { ok: false, status: 422, error: `Chọn danh sách cùng nước (${input.countryCode}).` };
  }
  const raw = Array.isArray(input?.patterns) ? input.patterns : splitPatternText(input?.patterns);
  const { valid, invalid } = cleanPatterns(raw);
  if (invalid.length) return { ok: false, status: 422, error: invalidMsg(invalid) };
  if (!valid.length) return { ok: false, status: 422, error: 'Chọn ít nhất một số hoặc dãy.' };
  return planAdd(target, valid);
}

/** Xem trước khi thêm dãy vào danh sách. input: { patterns, countryCode? } */
export function previewAdd(store, listId, input) {
  const plan = planAddToList(store, listId, input);
  return plan.ok ? previewOf(plan) : plan;
}

/**
 * Thêm dãy vào danh sách (không đụng tới hàng chờ). input: { patterns, countryCode?, version? }
 * Có `version` mà danh sách đã sang phiên bản khác thì báo 409 để xem trước lại.
 */
export function addToList(store, listId, input) {
  const plan = planAddToList(store, listId, input);
  if (!plan.ok) return plan;
  const stale = staleError(plan.target, input?.version);
  if (stale) return stale;
  if (plan.limitError) return { ok: false, status: 422, error: plan.limitError };
  const list = store.updateList(plan.target.id, { patterns: plan.after });
  const { added, dup, covered } = tally(plan);
  const what = added ? `thêm ${plural(added)} dãy` : 'không có dãy mới';
  const version = plan.changed ? `, phiên bản ${list.version}` : '';
  return { ok: true, list, added, message: `“${list.name}”: ${what}${droppedNote(covered, dup)}${version}.` };
}

function staleError(target, version) {
  if (version === undefined || Number(version) === target.version) return null;
  return {
    ok: false,
    status: 409,
    error: `“${target.name}” vừa được sửa (phiên bản ${target.version}). Hãy xem trước lại.`,
  };
}

function tally(plan) {
  const dup = plan.skipped.filter((x) => !x.by).length;
  return { added: plan.added.length, dup, covered: plan.removed.length + plan.skipped.length - dup };
}

/**
 * Duyệt / gộp / từ chối một bản gửi.
 * input: { action: 'approve' | 'merge' | 'reject', name?, patterns?: string | string[], tags?, target?, version? }
 * Tag: duyệt thì dùng tags (thiếu thì tag của bản gửi); gộp thì thêm tag của bản gửi vào danh sách đích.
 * Thiếu name/patterns thì dùng đúng nội dung người dùng gửi (nút trong tin nhắn Telegram).
 * Gộp có `version` (từ lúc xem trước) mà danh sách đã sang phiên bản khác thì báo 409 để xem trước lại.
 * Dãy nằm trọn trong dãy khác bị bỏ khi duyệt và khi gộp.
 * Trả về { ok: true, kind, list?, added?, dropped?, message } hoặc { ok: false, error, status }.
 * Thành công thì bản gửi bị xoá khỏi hàng chờ và events.submissionResolved được gọi.
 */
export function resolveSubmission(store, id, input, { events = NO_EVENTS, by } = {}) {
  const sub = store.getSubmission(Number(id));
  if (!sub) return { ok: false, status: 404, error: 'Bản gửi không còn trong hàng chờ.' };
  const action = input?.action;
  // Token đẩy của người gửi đọc trước khi bản gửi bị xoá, để báo "đã được duyệt" (src/push.js).
  const pushToken = store.submissionPushToken?.(sub.id) ?? null;
  const done = (out) => {
    events.submissionResolved({ ...sub, pushToken }, { ...out, by });
    return { ok: true, ...out };
  };

  if (action === 'reject') {
    store.deleteSubmission(sub.id);
    return done({ kind: 'rejected', message: `Đã từ chối “${sub.name}”.` });
  }
  if (action !== 'approve' && action !== 'merge') return { ok: false, status: 400, error: 'Hành động không rõ.' };

  if (action === 'approve') {
    const name = input.name === undefined ? sub.name : cleanName(input.name);
    const read = readPatterns(sub, input);
    if (read.error) return read.error;
    if (!name) return { ok: false, status: 422, error: 'Cần tên danh sách.' };
    const { kept, dropped } = compactPatterns(read.valid);
    const limitErr = numberLimitError(kept);
    if (limitErr) return { ok: false, status: 422, error: limitErr };
    const list = store.tx(() => {
      const tags = input.tags === undefined ? sub.tags : cleanTags(input.tags);
      const l = store.createList({ name, countryCode: sub.countryCode, patterns: kept, tags });
      store.deleteSubmission(sub.id);
      return l;
    });
    return done({
      kind: 'approved',
      list,
      dropped: dropped.length,
      message: `Đã duyệt “${list.name}” (${list.countryCode})${droppedNote(dropped.length)}.`,
    });
  }

  const plan = planMerge(store, sub, input);
  if (!plan.ok) return plan;
  const stale = staleError(plan.target, input.version);
  if (stale) return stale;
  if (plan.limitError) return { ok: false, status: 422, error: plan.limitError };
  const list = store.tx(() => {
    const tags = cleanTags([...plan.target.tags, ...sub.tags]);
    const l = store.updateList(plan.target.id, { patterns: plan.after, tags });
    store.deleteSubmission(sub.id);
    return l;
  });
  const { added, dup, covered } = tally(plan);
  const what = added ? `thêm ${plural(added)} dãy` : 'không có dãy mới';
  return done({
    kind: 'merged',
    list,
    added,
    dropped: dup + covered,
    message: `Đã gộp vào “${list.name}”: ${what}${droppedNote(covered, dup)}, phiên bản ${list.version}.`,
  });
}

/**
 * Lưu hoặc xoá một danh sách đã duyệt.
 * input: { action: 'save' | 'delete', name, patterns: string | string[], hidden: boolean, tags?, sources?: string }
 * tags / sources thiếu thì giữ nguyên (Mini App Telegram chưa sửa hai mục này).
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
  const { kept, dropped } = compactPatterns(valid);
  const limitErr = numberLimitError(kept);
  if (limitErr) return { ok: false, status: 422, error: limitErr };
  let sources;
  if (input.sources !== undefined) {
    const parsed = parseSources(input.sources);
    if (parsed.error) return { ok: false, status: 422, error: parsed.error };
    sources = parsed.sources;
  }
  const tags = input.tags === undefined ? undefined : cleanTags(input.tags);
  const updated = store.updateList(list.id, { name, patterns: kept, hidden: !!input.hidden, tags, sources });
  const message =
    (updated.version !== list.version ? `Đã lưu, phiên bản ${updated.version}` : 'Đã lưu (dãy số không đổi)') +
    `${droppedNote(dropped.length)}.`;
  return { ok: true, list: updated, message };
}
