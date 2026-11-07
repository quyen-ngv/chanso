import { Hono } from 'hono';
import { secureHeaders } from 'hono/secure-headers';
import { HTTPException } from 'hono/http-exception';
import { apiRoutes } from './api.js';
import { adminRoutes } from './admin.js';

/** Ghép ứng dụng. Tách khỏi index.js để kiểm thử không cần mở cổng. */
export function createApp(store, { adminPassword, sessionSecret, secureCookie = true, maxPending } = {}) {
  const app = new Hono();
  app.use('*', secureHeaders());

  app.get('/', (c) => c.text('chanso: máy chủ danh sách cộng đồng. API ở /api/v1.\n'));
  app.get('/healthz', (c) => c.json({ ok: true }));

  app.route('/api/v1', apiRoutes(store, { maxPending }));
  if (adminPassword) {
    app.route('/admin', adminRoutes(store, { password: adminPassword, sessionSecret, secureCookie }));
  } else {
    app.all('/admin/*', (c) => c.text('Chưa đặt ADMIN_PASSWORD nên trang quản trị đang tắt.', 503));
  }

  app.onError((err, c) => {
    if (err instanceof HTTPException) return err.getResponse();
    console.error(err);
    return c.json({ error: 'Lỗi máy chủ.' }, 500);
  });
  return app;
}
