import { serve } from '@hono/node-server';
import { randomBytes } from 'node:crypto';
import { openDb } from './db.js';
import { seedIfEmpty, upgradeSamples } from './seed.js';
import { runMigrations } from './migrations.js';
import { createApp } from './app.js';
import { PIN_RE } from './admin.js';

const env = process.env;
const port = Number(env.PORT ?? 3000);
const host = env.HOST ?? '0.0.0.0';
const dbPath = env.DATABASE_PATH ?? './data/chanso.db';
const adminPin = (env.ADMIN_PIN ?? '').trim();

if (!PIN_RE.test(adminPin)) {
  console.error('Lỗi: cần biến môi trường ADMIN_PIN gồm đúng 8 chữ số (mã PIN vào trang /admin).');
  process.exit(1);
}

const store = openDb(dbPath);
if (env.SEED !== 'false') seedIfEmpty(store);
upgradeSamples(store);
runMigrations(store);

const app = createApp(store, {
  adminPin,
  // Không đặt SESSION_SECRET thì mỗi lần khởi động lại phải đăng nhập lại.
  sessionSecret: env.SESSION_SECRET || randomBytes(32).toString('hex'),
  // Đặt COOKIE_SECURE=false khi chạy local bằng http.
  secureCookie: env.COOKIE_SECURE !== 'false',
  maxPending: Number(env.MAX_PENDING ?? 5000),
});

const server = serve({ fetch: app.fetch, port, hostname: host }, (info) => {
  console.log(`chanso đang chạy ở http://${host}:${info.port} (DB: ${dbPath})`);
});

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    server.close(() => {
      store.close();
      process.exit(0);
    });
  });
}
