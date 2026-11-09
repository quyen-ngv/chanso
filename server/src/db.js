import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { numberCount, MAX_NUMBERS_PER_LIST } from './patterns.js';

/** ISO 8601 không phần mili giây: JSONDecoder `.iso8601` của Swift không đọc được "…00.000Z". */
export function isoNow() {
  return new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
}

/** Số ngày giữ thống kê số/dãy đã gửi. */
export const REPORT_KEEP_DAYS = 365;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS lists (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  country_code  TEXT NOT NULL,
  patterns      TEXT NOT NULL,           -- JSON mảng chuỗi, đã chuẩn hoá và sắp xếp
  pattern_count INTEGER NOT NULL,
  number_count  INTEGER NOT NULL,
  version       INTEGER NOT NULL DEFAULT 1,
  downloads     INTEGER NOT NULL DEFAULT 0, -- trả ra app là userCount (lượt tải, không định danh ai)
  hidden        INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS lists_country ON lists (country_code, hidden);

-- Hàng chờ duyệt. Chỉ giữ tên danh sách, mã nước, các dãy số và ngày gửi (không giờ).
-- Không có IP, thiết bị, phiên bản app hay bất kỳ thông tin nào về người gửi.
CREATE TABLE IF NOT EXISTS submissions (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  name         TEXT NOT NULL,
  country_code TEXT NOT NULL,
  patterns     TEXT NOT NULL,
  fingerprint  TEXT NOT NULL,             -- băm của mã nước + dãy số, để bỏ bản gửi trùng
  created_on   TEXT NOT NULL              -- YYYY-MM-DD
);
CREATE INDEX IF NOT EXISTS submissions_fp ON submissions (fingerprint);

-- Giá trị đếm, ví dụ next_list_id: mã số kế tiếp cho danh sách (không dùng lại mã đã xoá).
CREATE TABLE IF NOT EXISTS meta (
  key   TEXT PRIMARY KEY,
  value INTEGER NOT NULL
);

-- Tin nhắn Telegram báo bản gửi mới (để sửa thành "Đã duyệt…" khi xử lý ở bất kỳ đâu).
-- chat_id là của người quản trị, không phải người gửi.
CREATE TABLE IF NOT EXISTS tg_messages (
  submission_id INTEGER NOT NULL,
  chat_id       INTEGER NOT NULL,
  message_id    INTEGER NOT NULL,
  PRIMARY KEY (submission_id, chat_id, message_id)
);

-- Thống kê số/dãy được nhiều người gửi (src/repeats.js): mỗi dòng là một dãy trong một lần gửi.
-- Không có tên danh sách hay bất kỳ thông tin nào về người gửi; mỗi lần gửi tính là một người.
-- Giữ REPORT_KEEP_DAYS ngày, kể cả khi bản gửi đã duyệt hoặc từ chối.
CREATE TABLE IF NOT EXISTS reports (
  batch        INTEGER NOT NULL,          -- mã bản gửi lúc nhận (AUTOINCREMENT nên không dùng lại)
  country_code TEXT NOT NULL,
  pattern      TEXT NOT NULL,
  reported_on  TEXT NOT NULL,             -- YYYY-MM-DD
  PRIMARY KEY (batch, pattern)
);
CREATE INDEX IF NOT EXISTS reports_day ON reports (reported_on);

-- Các bước sửa dữ liệu một lần (src/migrations.js) đã chạy.
CREATE TABLE IF NOT EXISTS migrations (
  id         TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL
);
`;

export function openDb(path) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
  db.exec(SCHEMA);
  return new Store(db);
}

function fingerprint(countryCode, patterns) {
  return createHash('sha256').update(countryCode + '|' + patterns.join(',')).digest('hex');
}


function rowToList(r) {
  if (!r) return null;
  return {
    id: r.id,
    name: r.name,
    countryCode: r.country_code,
    patterns: JSON.parse(r.patterns),
    patternCount: r.pattern_count,
    numberCount: r.number_count,
    userCount: r.downloads,
    version: r.version,
    hidden: !!r.hidden,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function rowToSubmission(r) {
  if (!r) return null;
  return {
    id: r.id,
    name: r.name,
    countryCode: r.country_code,
    patterns: JSON.parse(r.patterns),
    createdOn: r.created_on,
  };
}

export class Store {
  constructor(db) {
    this.db = db;
  }

  tx(fn) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const out = fn();
      this.db.exec('COMMIT');
      return out;
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }

  close() {
    this.db.close();
  }

  // ---- Danh sách ----

  publicLists(countryCode) {
    return this.db
      .prepare(
        `SELECT id, name, country_code, pattern_count, number_count, downloads, version, updated_at
           FROM lists WHERE country_code = ? AND hidden = 0 AND number_count <= ?
          ORDER BY downloads DESC, name COLLATE NOCASE, CAST(id AS INTEGER)`,
      )
      .all(countryCode, MAX_NUMBERS_PER_LIST)
      .map((r) => ({
        id: r.id,
        name: r.name,
        countryCode: r.country_code,
        patternCount: r.pattern_count,
        numberCount: r.number_count,
        userCount: r.downloads,
        version: r.version,
        updatedAt: r.updated_at,
      }));
  }

  allLists() {
    return this.db
      .prepare('SELECT * FROM lists ORDER BY country_code, name COLLATE NOCASE, CAST(id AS INTEGER)')
      .all()
      .map(rowToList);
  }

  listsForCountry(countryCode) {
    return this.db
      .prepare('SELECT * FROM lists WHERE country_code = ? ORDER BY name COLLATE NOCASE, CAST(id AS INTEGER)')
      .all(countryCode)
      .map(rowToList);
  }

  getList(id) {
    return rowToList(this.db.prepare('SELECT * FROM lists WHERE id = ?').get(id));
  }

  countLists() {
    return this.db.prepare('SELECT COUNT(*) AS n FROM lists').get().n;
  }

  countDownload(id) {
    this.db.prepare('UPDATE lists SET downloads = downloads + 1 WHERE id = ?').run(id);
  }

  /**
   * Mã số kế tiếp cho danh sách, dạng chuỗi ("1", "2", …) vì app đọc id là String.
   * Tăng dần, không dùng lại mã của danh sách đã xoá (app có thể vẫn giữ mã đó).
   */
  nextListId() {
    const stored = this.db.prepare("SELECT value FROM meta WHERE key = 'next_list_id'").get()?.value ?? 1;
    const maxNumeric =
      this.db
        .prepare("SELECT MAX(CAST(id AS INTEGER)) AS m FROM lists WHERE id GLOB '[1-9]*' AND id NOT GLOB '*[^0-9]*'")
        .get().m ?? 0;
    const id = Math.max(stored, maxNumeric + 1);
    this.db
      .prepare("INSERT INTO meta (key, value) VALUES ('next_list_id', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
      .run(id + 1);
    return String(id);
  }

  /** Đổi mọi mã không phải số (bản cũ dùng mã chữ) sang mã số, theo thứ tự tạo. Trả về [[cũ, mới], …]. */
  renumberListIds() {
    const old = this.db
      .prepare("SELECT id FROM lists WHERE NOT (id GLOB '[1-9]*' AND id NOT GLOB '*[^0-9]*') ORDER BY created_at, rowid")
      .all();
    return old.map(({ id }) => {
      const next = this.nextListId();
      this.db.prepare('UPDATE lists SET id = ? WHERE id = ?').run(next, id);
      return [id, next];
    });
  }

  createList({ id = this.nextListId(), name, countryCode, patterns }) {
    const now = isoNow();
    this.db
      .prepare(
        `INSERT INTO lists (id, name, country_code, patterns, pattern_count, number_count, version, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`,
      )
      .run(id, name, countryCode, JSON.stringify(patterns), patterns.length, numberCount(patterns), now, now);
    return this.getList(id);
  }

  /**
   * Sửa tên / dãy số / ẩn hiện. `version` chỉ tăng khi dãy số đổi (app dựa vào đó để biết có bản mới).
   * Trả về danh sách sau khi sửa, hoặc null nếu không có.
   */
  updateList(id, { name, patterns, hidden }) {
    const cur = this.getList(id);
    if (!cur) return null;
    const next = {
      name: name ?? cur.name,
      patterns: patterns ?? cur.patterns,
      hidden: hidden ?? cur.hidden,
    };
    const contentChanged = JSON.stringify(next.patterns) !== JSON.stringify(cur.patterns);
    const changed = contentChanged || next.name !== cur.name || next.hidden !== cur.hidden;
    if (!changed) return cur;
    this.db
      .prepare(
        `UPDATE lists SET name = ?, patterns = ?, pattern_count = ?, number_count = ?,
                          version = version + ?, hidden = ?, updated_at = ?
          WHERE id = ?`,
      )
      .run(
        next.name,
        JSON.stringify(next.patterns),
        next.patterns.length,
        numberCount(next.patterns),
        contentChanged ? 1 : 0,
        next.hidden ? 1 : 0,
        isoNow(),
        id,
      );
    return this.getList(id);
  }

  deleteList(id) {
    return this.db.prepare('DELETE FROM lists WHERE id = ?').run(id).changes > 0;
  }

  /** Danh sách cùng nước có tên trùng (không phân biệt hoa thường). */
  findListByName(countryCode, name) {
    return rowToList(
      this.db
        .prepare('SELECT * FROM lists WHERE country_code = ? AND name = ? COLLATE NOCASE ORDER BY created_at LIMIT 1')
        .get(countryCode, name),
    );
  }

  // ---- Bước sửa dữ liệu một lần ----

  /** Chạy fn đúng một lần cho mỗi id (ghi lại trong bảng migrations). Trả về true nếu vừa chạy. */
  runOnce(id, fn) {
    return this.tx(() => {
      if (this.db.prepare('SELECT 1 FROM migrations WHERE id = ?').get(id)) return false;
      fn();
      this.db.prepare('INSERT INTO migrations (id, applied_at) VALUES (?, ?)').run(id, isoNow());
      return true;
    });
  }

  // ---- Hàng chờ ----

  /** Thêm bản gửi. Trả về mã bản gửi, hoặc false nếu đã có bản chờ duyệt giống hệt. */
  addSubmission({ name, countryCode, patterns }) {
    const fp = fingerprint(countryCode, patterns);
    const dup = this.db.prepare('SELECT 1 FROM submissions WHERE fingerprint = ?').get(fp);
    if (dup) return false;
    const today = isoNow().slice(0, 10);
    return this.tx(() => {
      const r = this.db
        .prepare(
          'INSERT INTO submissions (name, country_code, patterns, fingerprint, created_on) VALUES (?, ?, ?, ?, ?)',
        )
        .run(name, countryCode, JSON.stringify(patterns), fp, today);
      const batch = Number(r.lastInsertRowid);
      const add = this.db.prepare(
        'INSERT OR IGNORE INTO reports (batch, country_code, pattern, reported_on) VALUES (?, ?, ?, ?)',
      );
      for (const p of patterns) add.run(batch, countryCode, p, today);
      const cutoff = new Date(Date.now() - REPORT_KEEP_DAYS * 86_400_000).toISOString().slice(0, 10);
      this.db.prepare('DELETE FROM reports WHERE reported_on < ?').run(cutoff);
      return batch;
    });
  }

  /** Mọi dòng thống kê (cùng nước nếu có countryCode): [{ batch, countryCode, pattern, reportedOn }]. */
  reports(countryCode) {
    const sql = 'SELECT batch, country_code AS countryCode, pattern, reported_on AS reportedOn FROM reports';
    return countryCode
      ? this.db.prepare(sql + ' WHERE country_code = ?').all(countryCode)
      : this.db.prepare(sql).all();
  }

  pendingSubmissions() {
    return this.db.prepare('SELECT * FROM submissions ORDER BY id').all().map(rowToSubmission);
  }

  countPending() {
    return this.db.prepare('SELECT COUNT(*) AS n FROM submissions').get().n;
  }

  getSubmission(id) {
    return rowToSubmission(this.db.prepare('SELECT * FROM submissions WHERE id = ?').get(id));
  }

  // ---- Tin nhắn Telegram ----

  addTgMessage(submissionId, chatId, messageId) {
    this.db
      .prepare('INSERT OR IGNORE INTO tg_messages (submission_id, chat_id, message_id) VALUES (?, ?, ?)')
      .run(submissionId, chatId, messageId);
  }

  tgMessages(submissionId) {
    return this.db
      .prepare('SELECT chat_id AS chatId, message_id AS messageId FROM tg_messages WHERE submission_id = ?')
      .all(submissionId);
  }

  deleteTgMessages(submissionId) {
    this.db.prepare('DELETE FROM tg_messages WHERE submission_id = ?').run(submissionId);
  }

  /** Duyệt hoặc từ chối xong thì xoá bản gửi (tên và dãy số); bảng reports vẫn giữ dãy số để thống kê. */
  deleteSubmission(id) {
    return this.db.prepare('DELETE FROM submissions WHERE id = ?').run(id).changes > 0;
  }
}
