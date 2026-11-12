// Cache huy hiệu xác minh (listStats trong repeats.js) theo nước. Tính một nước có thể mất vài giây, nên:
// - không bao giờ để yêu cầu của app chờ khi đã có bản cũ: trả bản cũ ngay, tính lại ở chế độ nền;
// - chỉ tính lại khi dữ liệu đổi (store.rev tăng: duyệt/sửa/xoá danh sách, có bản gửi mới), không theo giờ;
// - ở máy chủ thật, phép tính chạy trong worker thread (src/stats-worker.js) để không chặn các yêu cầu khác.
import { Worker } from 'node:worker_threads';
import { listStats } from './repeats.js';

/** Tính ngay trong tiến trình (dùng cho kiểm thử và cơ sở dữ liệu :memory:). */
export const inProcess = (store) => async (country) =>
  listStats(store, store.listsForCountry(country).filter((l) => !l.hidden));

/** Tính trong một worker thread riêng, mở cơ sở dữ liệu ở chế độ chỉ đọc. Trả về compute(country) → Promise<Map>. */
export function workerCompute(dbPath, log = console) {
  let worker = null;
  let seq = 0;
  const waiting = new Map();
  const start = () => {
    worker = new Worker(new URL('./stats-worker.js', import.meta.url), { workerData: { path: dbPath } });
    worker.unref();
    worker.on('message', ({ id, stats, error }) => {
      const w = waiting.get(id);
      if (!w) return;
      waiting.delete(id);
      error ? w.reject(new Error(error)) : w.resolve(new Map(stats));
    });
    worker.on('error', (e) => log.warn(`Worker thống kê lỗi: ${e.message}`));
    worker.on('exit', () => {
      worker = null;
      for (const w of waiting.values()) w.reject(new Error('Worker thống kê đã dừng.'));
      waiting.clear();
    });
  };
  const compute = (country) =>
    new Promise((resolve, reject) => {
      if (!worker) start();
      const id = ++seq;
      waiting.set(id, { resolve, reject });
      worker.postMessage({ id, country });
    });
  /** Dừng worker (kiểm thử, tắt máy chủ). */
  compute.close = () => worker?.terminate();
  return compute;
}

/**
 * get(country) → Promise<{ stats: Map(listId → huy hiệu), version }>.
 * version tăng mỗi lần có kết quả mới, để cache câu trả lời của API biết khi nào phải dựng lại.
 */
export function createStatsCache(store, { compute = inProcess(store), log = console } = {}) {
  const entries = new Map();
  let version = 0;

  const refresh = (country) => {
    let e = entries.get(country);
    if (!e) entries.set(country, (e = { stats: null, rev: -1, version: 0, pending: null }));
    if (e.pending) return e.pending;
    const rev = store.rev;
    e.pending = compute(country).then(
      (stats) => {
        Object.assign(e, { stats, rev, version: ++version, pending: null });
        return e;
      },
      (err) => {
        e.pending = null;
        throw err;
      },
    );
    return e.pending;
  };

  return {
    async get(country) {
      const e = entries.get(country);
      if (e?.stats) {
        if (e.rev !== store.rev) refresh(country).catch((err) => log.warn(`Tính huy hiệu ${country} lỗi: ${err.message}`));
        return e;
      }
      return refresh(country);
    },
    /** Tính sẵn lúc khởi động để người đầu tiên không phải chờ. */
    warm(countries) {
      for (const c of countries) refresh(c).catch((err) => log.warn(`Tính huy hiệu ${c} lỗi: ${err.message}`));
    },
  };
}
