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

-- Khoá Apple App Attest đã đăng ký (src/appattest.js): mỗi lần cài app một khoá ngẫu nhiên do chip bảo mật tạo,
-- không gắn với tên, số điện thoại hay Apple ID. Dùng để đếm số máy thật khác nhau đã gửi một dãy.
CREATE TABLE IF NOT EXISTS attest_keys (
  key_id      TEXT PRIMARY KEY,           -- base64, = SHA-256 của khoá công khai
  public_key  TEXT NOT NULL,              -- PEM
  counter     INTEGER NOT NULL DEFAULT 0, -- bộ đếm của lần ký gần nhất, chống phát lại
  environment TEXT NOT NULL,              -- production | development
  created_on  TEXT NOT NULL               -- YYYY-MM-DD
);

-- Máy nhận thông báo đẩy (src/push.js). App gửi lên mỗi lần mở khi người dùng đã cho phép thông báo.
-- Token APNs là mã Apple cấp cho một lần cài app; không có tên, số điện thoại hay Apple ID.
CREATE TABLE IF NOT EXISTS devices (
  token          TEXT PRIMARY KEY,        -- hex
  environment    TEXT NOT NULL,           -- production | sandbox
  country_code   TEXT NOT NULL,
  language       TEXT NOT NULL,           -- vi | en
  trial_end      TEXT,                    -- ISO, NULL nếu không rõ
  purchased      INTEGER NOT NULL DEFAULT 0,
  prefs          TEXT NOT NULL DEFAULT '{}', -- JSON { approved, newLists, listUpdates, reminders }: loại thông báo đã bật
  installed      TEXT NOT NULL DEFAULT '[]', -- JSON mã danh sách cộng đồng đang cài
  reminders_sent INTEGER NOT NULL DEFAULT 0, -- đã gửi bao nhiêu mốc nhắc mua (xem REMINDER_OFFSETS)
  updated_at     TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS devices_country ON devices (country_code);

-- Mốc đã báo cho từng danh sách (phiên bản), để chỉ báo "danh sách mới" và "có bản mới" một lần.
-- Lượt nhắc mua đã gửi thành công (src/push.js), để thống kê: mỗi máy, mỗi mốc, mỗi loại một dòng.
-- step là chỉ số trong REMINDER_OFFSETS; kind: alert (thông báo nhìn thấy) | wake (thông báo ẩn lúc hết hạn).
CREATE TABLE IF NOT EXISTS reminder_log (
  token   TEXT NOT NULL,
  step    INTEGER NOT NULL,
  kind    TEXT NOT NULL,
  sent_at TEXT NOT NULL,
  PRIMARY KEY (token, step, kind)
);
CREATE TABLE IF NOT EXISTS push_seen (
  list_id TEXT PRIMARY KEY,
  version INTEGER NOT NULL
);
`;

// Cột thêm sau bản đầu; CREATE TABLE IF NOT EXISTS không thêm cột cho bảng đã có.
const COLUMNS = [
  ['lists', 'tags', "TEXT NOT NULL DEFAULT '[]'"], // JSON mảng mã tag (src/tags.js)
  ['lists', 'sources', "TEXT NOT NULL DEFAULT '[]'"],  // JSON [{ title, url }]: nguồn trên internet
  ['submissions', 'tags', "TEXT NOT NULL DEFAULT '[]'"],
  ['submissions', 'origins', "TEXT NOT NULL DEFAULT '{}'"], // JSON { dãy: scan | manual | community }
  ['submissions', 'verified', 'INTEGER NOT NULL DEFAULT 0'],
  ['reports', 'origin', 'TEXT'],                       // scan | manual | community | NULL (app cũ)
  ['reports', 'device', 'TEXT'],                       // mã máy đã xác thực (deviceTag), NULL nếu chưa xác thực
  ['submissions', 'push_token', 'TEXT'],               // token APNs của máy gửi, để báo khi được duyệt; xoá cùng bản gửi
];

export function openDb(path) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
  db.exec(SCHEMA);
  for (const [table, col, def] of COLUMNS) {
    const has = db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === col);
    if (!has) db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
  }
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
    tags: JSON.parse(r.tags ?? '[]'),
    sources: JSON.parse(r.sources ?? '[]'),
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
    tags: JSON.parse(r.tags ?? '[]'),
    origins: JSON.parse(r.origins ?? '{}'),
    verified: !!r.verified,
    createdOn: r.created_on,
  };
}

export class Store {
  constructor(db) {
    this.db = db;
    /** Tăng mỗi lần danh sách hoặc bảng thống kê đổi; cache của API (src/statscache.js) dựa vào đây để biết đã cũ. */
    this.rev = 0;
    /** Tăng mỗi lần đếm lượt tải (userCount trong /lists). */
    this.downloadsRev = 0;
  }

  touch() {
    this.rev++;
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
        `SELECT id, name, country_code, pattern_count, number_count, downloads, version, updated_at, tags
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
        tags: JSON.parse(r.tags),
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
    this.downloadsRev++;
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
      this.touch();
      return [id, next];
    });
  }

  createList({ id = this.nextListId(), name, countryCode, patterns, tags = [], sources = [] }) {
    const now = isoNow();
    this.db
      .prepare(
        `INSERT INTO lists (id, name, country_code, patterns, pattern_count, number_count, version, tags, sources, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)`,
      )
      .run(id, name, countryCode, JSON.stringify(patterns), patterns.length, numberCount(patterns),
        JSON.stringify(tags), JSON.stringify(sources), now, now);
    this.touch();
    return this.getList(id);
  }

  /**
   * Sửa tên / dãy số / ẩn hiện. `version` chỉ tăng khi dãy số đổi (app dựa vào đó để biết có bản mới).
   * Trả về danh sách sau khi sửa, hoặc null nếu không có.
   */
  updateList(id, { name, patterns, hidden, tags, sources }) {
    const cur = this.getList(id);
    if (!cur) return null;
    const next = {
      name: name ?? cur.name,
      patterns: patterns ?? cur.patterns,
      hidden: hidden ?? cur.hidden,
      tags: tags ?? cur.tags,
      sources: sources ?? cur.sources,
    };
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const contentChanged = !same(next.patterns, cur.patterns);
    const changed = contentChanged || next.name !== cur.name || next.hidden !== cur.hidden ||
      !same(next.tags, cur.tags) || !same(next.sources, cur.sources);
    if (!changed) return cur;
    this.db
      .prepare(
        `UPDATE lists SET name = ?, patterns = ?, pattern_count = ?, number_count = ?,
                          version = version + ?, hidden = ?, tags = ?, sources = ?, updated_at = ?
          WHERE id = ?`,
      )
      .run(
        next.name,
        JSON.stringify(next.patterns),
        next.patterns.length,
        numberCount(next.patterns),
        contentChanged ? 1 : 0,
        next.hidden ? 1 : 0,
        JSON.stringify(next.tags),
        JSON.stringify(next.sources),
        isoNow(),
        id,
      );
    this.touch();
    return this.getList(id);
  }

  deleteList(id) {
    this.touch();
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
      this.touch();
      return true;
    });
  }

  // ---- Hàng chờ ----

  /** Thêm bản gửi. Trả về mã bản gửi, hoặc false nếu đã có bản chờ duyệt giống hệt. */
  /**
   * origins: { dãy: scan | manual | community } (app cũ không gửi). device: mã máy đã xác thực App Attest
   * (deviceTag trong appattest.js) hoặc null. Cùng một máy gửi nhiều lần vẫn chỉ tính là một người trong thống kê.
   */
  addSubmission({ name, countryCode, patterns, tags = [], origins = {}, device = null, pushToken = null }) {
    const fp = fingerprint(countryCode, patterns);
    const dup = this.db.prepare('SELECT 1 FROM submissions WHERE fingerprint = ?').get(fp);
    if (dup) return false;
    const today = isoNow().slice(0, 10);
    return this.tx(() => {
      const r = this.db
        .prepare(
          `INSERT INTO submissions (name, country_code, patterns, fingerprint, created_on, tags, origins, verified, push_token)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(name, countryCode, JSON.stringify(patterns), fp, today, JSON.stringify(tags), JSON.stringify(origins), device ? 1 : 0, pushToken);
      const batch = Number(r.lastInsertRowid);
      const add = this.db.prepare(
        'INSERT OR IGNORE INTO reports (batch, country_code, pattern, reported_on, origin, device) VALUES (?, ?, ?, ?, ?, ?)',
      );
      for (const p of patterns) add.run(batch, countryCode, p, today, origins[p] ?? null, device);
      const cutoff = new Date(Date.now() - REPORT_KEEP_DAYS * 86_400_000).toISOString().slice(0, 10);
      this.db.prepare('DELETE FROM reports WHERE reported_on < ?').run(cutoff);
      this.touch();
      return batch;
    });
  }

  /** Mọi dòng thống kê (cùng nước nếu có countryCode): [{ batch, countryCode, pattern, reportedOn }]. */
  reports(countryCode) {
    const sql =
      'SELECT batch, country_code AS countryCode, pattern, reported_on AS reportedOn, origin, device FROM reports';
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

  /** Token APNs của máy đã gửi bản này (không có trong getSubmission để khỏi lộ ra trang quản trị). */
  submissionPushToken(id) {
    return this.db.prepare('SELECT push_token FROM submissions WHERE id = ?').get(id)?.push_token ?? null;
  }

  // ---- Máy nhận thông báo đẩy ----

  upsertDevice({ token, environment, countryCode, language, trialEnd, purchased, prefs, installed }) {
    this.db
      .prepare(
        `INSERT INTO devices (token, environment, country_code, language, trial_end, purchased, prefs, installed, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(token) DO UPDATE SET environment = excluded.environment, country_code = excluded.country_code,
           language = excluded.language, trial_end = excluded.trial_end, purchased = excluded.purchased,
           prefs = excluded.prefs, installed = excluded.installed, updated_at = excluded.updated_at,
           reminders_sent = CASE WHEN devices.trial_end IS excluded.trial_end THEN devices.reminders_sent ELSE 0 END`,
      )
      .run(token, environment, countryCode, language, trialEnd, purchased ? 1 : 0, JSON.stringify(prefs),
        JSON.stringify(installed), isoNow());
  }

  deleteDevice(token) {
    this.db.prepare('DELETE FROM devices WHERE token = ?').run(token);
  }

  devices() {
    return this.db.prepare('SELECT * FROM devices').all().map((r) => ({
      token: r.token,
      environment: r.environment,
      countryCode: r.country_code,
      language: r.language,
      trialEnd: r.trial_end,
      purchased: !!r.purchased,
      prefs: JSON.parse(r.prefs),
      installed: JSON.parse(r.installed),
      remindersSent: r.reminders_sent,
    }));
  }

  getDevice(token) {
    return this.devices().find((d) => d.token === token) ?? null;
  }

  setRemindersSent(token, n) {
    this.db.prepare('UPDATE devices SET reminders_sent = ? WHERE token = ?').run(n, token);
  }

  logReminder(token, step, kind) {
    this.db
      .prepare('INSERT OR IGNORE INTO reminder_log (token, step, kind, sent_at) VALUES (?, ?, ?, ?)')
      .run(token, step, kind, isoNow());
  }

  /**
   * Thống kê dùng thử và nhắc mua. Chỉ tính máy đã bật thông báo (bảng devices).
   * → { devices, purchased, inTrial, expired, unknown, remindersOn,
   *     steps: [{ step, alerts, wakes, purchasedAfter }] } (purchasedAfter: máy đã nhận nhắc ở mốc đó, nay đã mua).
   */
  reminderStats(nowMs = Date.now()) {
    const out = { devices: 0, purchased: 0, inTrial: 0, expired: 0, unknown: 0, remindersOn: 0 };
    for (const d of this.devices()) {
      out.devices++;
      if (d.prefs.reminders === true) out.remindersOn++;
      const end = d.trialEnd ? Date.parse(d.trialEnd) : NaN;
      if (d.purchased) out.purchased++;
      else if (!Number.isFinite(end)) out.unknown++;
      else if (end > nowMs) out.inTrial++;
      else out.expired++;
    }
    const rows = this.db
      .prepare(
        `SELECT l.step, l.kind, COUNT(*) AS n, SUM(CASE WHEN d.purchased = 1 THEN 1 ELSE 0 END) AS bought
         FROM reminder_log l LEFT JOIN devices d ON d.token = l.token GROUP BY l.step, l.kind`,
      )
      .all();
    const steps = new Map();
    for (const r of rows) {
      const s = steps.get(r.step) ?? { step: r.step, alerts: 0, wakes: 0, purchasedAfter: 0 };
      if (r.kind === 'wake') s.wakes = r.n;
      else {
        s.alerts = r.n;
        s.purchasedAfter = r.bought ?? 0;
      }
      steps.set(r.step, s);
    }
    out.steps = [...steps.values()].sort((a, b) => a.step - b.step);
    return out;
  }

  /** Map(listId → version đã báo). */
  pushSeen() {
    return new Map(this.db.prepare('SELECT list_id, version FROM push_seen').all().map((r) => [r.list_id, r.version]));
  }

  setPushSeen(listId, version) {
    this.db
      .prepare('INSERT INTO push_seen (list_id, version) VALUES (?, ?) ON CONFLICT(list_id) DO UPDATE SET version = excluded.version')
      .run(listId, version);
  }

  // ---- Khoá App Attest ----

  getAttestKey(keyId) {
    const r = this.db.prepare('SELECT * FROM attest_keys WHERE key_id = ?').get(keyId);
    return r ? { keyId: r.key_id, publicKey: r.public_key, counter: r.counter, environment: r.environment } : null;
  }

  addAttestKey({ keyId, publicKey, environment }) {
    this.db
      .prepare(
        `INSERT INTO attest_keys (key_id, public_key, counter, environment, created_on) VALUES (?, ?, 0, ?, ?)
         ON CONFLICT(key_id) DO NOTHING`,
      )
      .run(keyId, publicKey, environment, isoNow().slice(0, 10));
  }

  /** Ghi bộ đếm mới nếu lớn hơn bộ đếm đã lưu. Trả về false nếu không lớn hơn (assertion bị phát lại). */
  bumpAttestCounter(keyId, counter) {
    return this.db.prepare('UPDATE attest_keys SET counter = ? WHERE key_id = ? AND counter < ?').run(counter, keyId, counter).changes > 0;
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
