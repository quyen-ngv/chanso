import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { NO_EVENTS } from './moderation.js';
import { cleanPatterns, normalizePattern, numberCount, numberLimitError, MAX_NUMBERS_PER_LIST, MAX_PATTERNS_PER_LIST } from './patterns.js';
import { cleanTags, ORIGINS } from './tags.js';
import { createStatsCache } from './statscache.js';
import { challengeStore, deviceTag, verifyAssertion, verifyAttestation } from './appattest.js';
import { createHash } from 'node:crypto';

export const COUNTRY_RE = /^[A-Z]{2}$/;
/** Token APNs: chuỗi hex (hiện 64 ký tự, Apple có thể dài hơn). */
const TOKEN_RE = /^[0-9a-f]{32,200}$/i;
const PUSH_PREFS = ['approved', 'newLists', 'listUpdates', 'reminders'];
const MAX_NAME = 80;
/** Tên dùng khi bản gửi không có tên (app cũ cho bỏ trống); quản trị viên đặt lại khi duyệt. */
export const UNNAMED_SUBMISSION = 'Chưa đặt tên';

export function cleanName(name) {
  return typeof name === 'string' ? name.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME) : '';
}

/** { dãy: scan | manual | community } của app, chỉ giữ dãy hợp lệ có trong bản gửi. */
function cleanOrigins(input, valid) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return {};
  const keep = new Set(valid);
  const out = {};
  for (const [k, v] of Object.entries(input)) {
    const p = normalizePattern(k);
    if (keep.has(p) && ORIGINS.has(v)) out[p] = v;
  }
  return out;
}

const sha256 = (b) => createHash('sha256').update(b).digest();
/** ETag của một câu trả lời JSON. */
const etagOf = (body) => '"' + createHash('sha1').update(body).digest('base64url').slice(0, 22) + '"';
/** Cloudflare có thể đổi ETag thành dạng yếu (W/"…") khi nén, nên so cả hai dạng. */
const matches = (header, etag) => !!header && header.split(',').some((t) => t.trim().replace(/^W\//, '') === etag);
const MAX_CACHED_LISTS = 500;

/**
 * API công khai cho app: /api/v1
 * attest: { appId, rootPem, now } để kiểm thử App Attest với chứng chỉ giả; challenges: challengeStore() dùng chung.
 */
export function apiRoutes(store, { maxPending = 5000, events = NO_EVENTS, attest = {}, challenges = challengeStore(), stats = createStatsCache(store) } = {}) {
  const api = new Hono();
  const badge = (s) => ({ reporters: s?.reporters ?? 0, verified: s?.verified ?? 0, scans: s?.scans ?? 0 });

  // Câu trả lời đã dựng sẵn: { key, body, etag }. key đổi khi dữ liệu, huy hiệu hoặc lượt tải đổi.
  const listsCache = new Map();
  const detailCache = new Map();
  const cached = (map, id, key, build) => {
    const hit = map.get(id);
    if (hit?.key === key) return hit;
    if (map.size >= MAX_CACHED_LISTS) map.clear();
    const body = JSON.stringify(build());
    const entry = { key, body, etag: etagOf(body) };
    map.set(id, entry);
    return entry;
  };
  const send = (c, { body, etag }) => {
    c.header('ETag', etag);
    if (matches(c.req.header('If-None-Match'), etag)) return c.body(null, 304);
    return c.body(body, 200, { 'Content-Type': 'application/json; charset=UTF-8' });
  };

  api.get('/lists', async (c) => {
    const country = String(c.req.query('country') ?? '').toUpperCase();
    if (!COUNTRY_RE.test(country)) {
      return c.json({ error: 'Cần tham số country là mã nước 2 chữ, ví dụ VN.' }, 400);
    }
    c.header('Cache-Control', 'public, max-age=60');
    const s = await stats.get(country);
    const key = `${store.rev}|${s.version}|${store.downloadsRev}`;
    return send(c, cached(listsCache, country, key, () => {
      const summaries = store.publicLists(country);
      const full = summaries.length ? store.listsForCountry(country) : [];
      const sourceCount = new Map(full.map((l) => [l.id, l.sources.length]));
      return summaries.map((x) => ({ ...x, ...badge(s.stats.get(x.id)), sourceCount: sourceCount.get(x.id) ?? 0 }));
    }));
  });

  api.get('/lists/:id', async (c) => {
    const list = store.getList(c.req.param('id'));
    // Danh sách vượt giới hạn (dữ liệu cũ) cũng không cho tải, để app không bị quá tải.
    if (!list || list.hidden || list.numberCount > MAX_NUMBERS_PER_LIST) {
      return c.json({ error: 'Không có danh sách này.' }, 404);
    }
    // ?preview=1: app chỉ mở xem các dãy bên trong (ví dụ để phân biệt danh sách trùng tên), không tính lượt tải.
    // Xem trước được Cloudflare giữ 60 giây (Cache Rule "chanso lists 60s"); lần tải thật phải tới máy chủ để đếm lượt tải.
    const preview = c.req.query('preview') === '1';
    c.header('Cache-Control', preview ? 'public, max-age=60' : 'private, no-cache');
    if (!preview) {
      store.countDownload(list.id);
      events.listDownloaded({ ...list, userCount: list.userCount + 1 });
    }
    const s = await stats.get(list.countryCode);
    return send(c, cached(detailCache, list.id, `${store.rev}|${s.version}`, () => {
      const st = s.stats.get(list.id);
      return {
        id: list.id,
        name: list.name,
        countryCode: list.countryCode,
        version: list.version,
        patterns: list.patterns,
        updatedAt: list.updatedAt,
        tags: list.tags,
        sources: list.sources,
        ...badge(st),
        patternStats: st?.patternStats ?? {},
      };
    }));
  });

  // ---- Apple App Attest (src/appattest.js) ----

  api.get('/attest/challenge', (c) => {
    c.header('Cache-Control', 'no-store');
    return c.json({ challenge: challenges.issue() });
  });

  api.post('/attest', bodyLimit({ maxSize: 16 * 1024, onError: (c) => c.json({ error: 'Nội dung quá lớn.' }, 413) }), async (c) => {
    let body;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: 'Cần JSON.' }, 400);
    }
    const { keyId, attestation, challenge } = body ?? {};
    if (typeof keyId !== 'string' || typeof attestation !== 'string') {
      return c.json({ error: 'Thiếu keyId hoặc attestation.', code: 'attest_invalid' }, 400);
    }
    if (!challenges.consume(challenge)) return c.json({ error: 'Challenge hết hạn hoặc đã dùng.', code: 'challenge' }, 400);
    try {
      const { publicKey, environment } = verifyAttestation({ keyId, attestation, clientDataHash: sha256(challenge), ...attest });
      store.addAttestKey({ keyId, publicKey, environment });
      return c.json({ ok: true });
    } catch (e) {
      return c.json({ error: `Xác thực không hợp lệ: ${e.message}.`, code: 'attest_invalid' }, 400);
    }
  });

  api.post(
    '/submissions',
    bodyLimit({ maxSize: 128 * 1024, onError: (c) => c.json({ error: 'Nội dung quá lớn.' }, 413) }),
    async (c) => {
      let body;
      let bytes;
      try {
        bytes = Buffer.from(await c.req.arrayBuffer());
        body = JSON.parse(bytes.toString('utf8'));
      } catch {
        return c.json({ error: 'Cần JSON.' }, 400);
      }
      // appVersion được nhận nhưng không lưu.
      // Tên không bắt buộc ở máy chủ để app cũ (cho bỏ trống tên) vẫn gửi được.
      const name = cleanName(body?.name) || UNNAMED_SUBMISSION;
      const countryCode = String(body?.countryCode ?? '').toUpperCase();
      const raw = body?.patterns;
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
      // Xác thực App Attest không bắt buộc: hỏng thì vẫn nhận bản gửi, chỉ không tính là máy đã xác thực.
      const { device, attestError } = checkAssertion(c, body, bytes);
      const added = store.addSubmission({
        name,
        countryCode,
        patterns: valid,
        tags: cleanTags(body?.tags),
        origins: cleanOrigins(body?.origins, valid),
        device,
        pushToken: TOKEN_RE.test(body?.pushToken ?? '') ? body.pushToken.toLowerCase() : null,
      });
      if (added) {
        events.submissionAdded(store.getSubmission(added));
      }
      return c.json(
        {
          status: 'pending',
          duplicate: !added,
          accepted: valid.length,
          rejected: invalid.length,
          verified: !!device,
          ...(attestError && { attestError }),
        },
        202,
      );
    },
  );

  /** Header X-Chanso-Key-Id + X-Chanso-Assertion ký SHA-256 của body. Trả { device } hoặc { attestError }. */
  function checkAssertion(c, body, bytes) {
    const keyId = c.req.header('x-chanso-key-id');
    const assertion = c.req.header('x-chanso-assertion');
    if (!keyId || !assertion) return { device: null };
    const key = store.getAttestKey(keyId);
    if (!key) return { device: null, attestError: 'unknown_key' };
    if (!challenges.consume(body?.challenge)) return { device: null, attestError: 'challenge' };
    try {
      const counter = verifyAssertion({ assertion, clientDataHash: sha256(bytes), publicKey: key.publicKey, ...attest });
      if (!store.bumpAttestCounter(keyId, counter)) return { device: null, attestError: 'invalid' };
      return { device: deviceTag(keyId) };
    } catch {
      return { device: null, attestError: 'invalid' };
    }
  }

  // ---- Máy nhận thông báo đẩy (src/push.js) ----

  // App gọi mỗi lần mở khi đã cho phép thông báo: token APNs, nước, ngôn ngữ, hạn dùng thử, đã mua chưa,
  // loại thông báo đã bật và các danh sách cộng đồng đang cài.
  api.post('/devices', bodyLimit({ maxSize: 16 * 1024, onError: (c) => c.json({ error: 'Nội dung quá lớn.' }, 413) }), async (c) => {
    let b;
    try {
      b = await c.req.json();
    } catch {
      return c.json({ error: 'Cần JSON.' }, 400);
    }
    const token = String(b?.token ?? '').toLowerCase();
    if (!TOKEN_RE.test(token)) return c.json({ error: 'token phải là chuỗi hex của APNs.' }, 422);
    const countryCode = String(b?.countryCode ?? '').toUpperCase();
    if (!COUNTRY_RE.test(countryCode)) return c.json({ error: 'countryCode phải là mã nước 2 chữ.' }, 422);
    const trialEnd = typeof b?.trialEnd === 'string' && Number.isFinite(Date.parse(b.trialEnd)) ? b.trialEnd : null;
    const prefs = {};
    for (const k of PUSH_PREFS) if (typeof b?.prefs?.[k] === 'boolean') prefs[k] = b.prefs[k];
    const installed = Array.isArray(b?.installed) ? b.installed.map(String).filter((x) => x.length <= 32).slice(0, 200) : [];
    store.upsertDevice({
      token,
      environment: b?.environment === 'sandbox' ? 'sandbox' : 'production',
      countryCode,
      language: b?.language === 'en' ? 'en' : 'vi',
      trialEnd,
      purchased: b?.purchased === true,
      prefs,
      installed,
    });
    return c.json({ ok: true });
  });

  // Người dùng tắt hết thông báo trong app: xoá máy khỏi danh sách nhận.
  api.delete('/devices/:token', (c) => {
    const token = c.req.param('token').toLowerCase();
    if (TOKEN_RE.test(token)) store.deleteDevice(token);
    return c.json({ ok: true });
  });

  api.notFound((c) => c.json({ error: 'Không có đường dẫn này.' }, 404));
  return api;
}
