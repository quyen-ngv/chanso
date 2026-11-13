import { serve } from '@hono/node-server';
import { randomBytes } from 'node:crypto';
import { openDb } from './db.js';
import { seedIfEmpty, upgradeSamples } from './seed.js';
import { runMigrations } from './migrations.js';
import { createApp } from './app.js';
import { PIN_RE } from './admin.js';
import { createTelegram, parseAdminIds } from './telegram.js';
import { readFileSync } from 'node:fs';
import { createApns } from './apns.js';
import { createPush } from './push.js';
import { createStatsCache, workerCompute } from './statscache.js';

const env = process.env;
const port = Number(env.PORT ?? 3000);
const host = env.HOST ?? '0.0.0.0';
const dbPath = env.DATABASE_PATH ?? './data/chanso.db';
// Trang web /admin (đăng nhập PIN) tắt mặc định: quản trị qua bot Telegram. Bật lại bằng ADMIN_WEB=true.
const adminWeb = env.ADMIN_WEB === 'true';
const adminPin = adminWeb ? (env.ADMIN_PIN ?? '').trim() : undefined;

if (adminWeb && !PIN_RE.test(adminPin)) {
  console.error('Lỗi: ADMIN_WEB=true cần ADMIN_PIN gồm đúng 8 chữ số (mã PIN vào trang /admin).');
  process.exit(1);
}
if (!adminWeb && !env.TELEGRAM_BOT_TOKEN) {
  console.warn('Cảnh báo: chưa có TELEGRAM_BOT_TOKEN và trang /admin đang tắt, nên không có cách nào duyệt danh sách.');
}

const store = openDb(dbPath);
if (env.SEED !== 'false') seedIfEmpty(store);
upgradeSamples(store);
runMigrations(store);

// Thông báo đẩy (tuỳ chọn): cần khoá APNs .p8 (APNS_KEY_PATH) và Key ID (APNS_KEY_ID).
const push =
  env.APNS_KEY_PATH && env.APNS_KEY_ID
    ? createPush(store, {
        send: createApns({
          keyPem: readFileSync(env.APNS_KEY_PATH, 'utf8'),
          keyId: env.APNS_KEY_ID.trim(),
          teamId: (env.APNS_TEAM_ID || '46G9SW9UYL').trim(),
          topic: 'buzz.livyatan.chanso',
        }).send,
      })
    : null;
if (!push) console.warn('Cảnh báo: chưa có APNS_KEY_PATH/APNS_KEY_ID, thông báo đẩy đang tắt.');

// Bot Telegram (tuỳ chọn): báo bản gửi mới, nút duyệt trong tin nhắn, Mini App quản trị ở /tg.
const telegram = env.TELEGRAM_BOT_TOKEN
  ? createTelegram(store, {
      token: env.TELEGRAM_BOT_TOKEN.trim(),
      adminIds: parseAdminIds(env.TELEGRAM_ADMIN_IDS),
      publicUrl: env.PUBLIC_URL || 'https://chanso.livyatan.buzz',
      extraEvents: push?.events,
    })
  : null;

// Huy hiệu xác minh: tính trong worker thread, chỉ tính lại khi dữ liệu đổi; tính sẵn cho các nước đang có danh sách.
const stats = createStatsCache(store, dbPath === ':memory:' ? {} : { compute: workerCompute(dbPath) });
stats.warm([...new Set(store.allLists().map((l) => l.countryCode))]);

const app = createApp(store, {
  stats,
  publicUrl: env.PUBLIC_URL || 'https://chanso.livyatan.buzz',
  telegram,
  push,
  adminPin,
  // Không đặt SESSION_SECRET thì mỗi lần khởi động lại phải đăng nhập lại.
  sessionSecret: env.SESSION_SECRET || randomBytes(32).toString('hex'),
  // Đặt COOKIE_SECURE=false khi chạy local bằng http.
  secureCookie: env.COOKIE_SECURE !== 'false',
  maxPending: Number(env.MAX_PENDING ?? 5000),
});

const server = serve({ fetch: app.fetch, port, hostname: host }, (info) => {
  console.log(`chanso đang chạy ở http://${host}:${info.port} (DB: ${dbPath})`);
  telegram
    ?.setup()
    .then(() => console.log('Telegram: đã đặt webhook và nút Quản trị.'))
    .catch((e) => console.warn(`Telegram: không đặt được webhook: ${e.message}`));
  push?.start();
});

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    telegram?.flushDownloads().catch(() => {});
    server.close(() => {
      store.close();
      process.exit(0);
    });
  });
}
