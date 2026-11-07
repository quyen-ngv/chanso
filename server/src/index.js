import { serve } from '@hono/node-server';
import { randomBytes } from 'node:crypto';
import { openDb } from './db.js';
import { seedIfEmpty } from './seed.js';
import { createApp } from './app.js';

const env = process.env;
const port = Number(env.PORT ?? 3000);
const host = env.HOST ?? '0.0.0.0';
const dbPath = env.DATABASE_PATH ?? './data/chanso.db';
const adminPassword = env.ADMIN_PASSWORD ?? '';

if (!adminPassword) console.warn('Cảnh báo: chưa đặt ADMIN_PASSWORD, trang quản trị bị tắt.');
else if (adminPassword.length < 12) console.warn('Cảnh báo: ADMIN_PASSWORD nên dài ít nhất 12 ký tự.');

const store = openDb(dbPath);
if (env.SEED !== 'false') seedIfEmpty(store);

const app = createApp(store, {
  adminPassword,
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
