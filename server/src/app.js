import { Hono } from 'hono';
import { secureHeaders } from 'hono/secure-headers';
import { HTTPException } from 'hono/http-exception';
import { apiRoutes } from './api.js';
import { adminRoutes } from './admin.js';
import { pageRoutes } from './pages.js';

/** Ghép ứng dụng. Tách khỏi index.js để kiểm thử không cần mở cổng. */
export function createApp(store, { adminPin, sessionSecret, secureCookie = true, maxPending } = {}) {
  const app = new Hono();
  app.use('*', secureHeaders());

  app.get('/', (c) => c.text('chanso: máy chủ danh sách cộng đồng. API ở /api/v1.\n'));
  app.get('/healthz', (c) => c.json({ ok: true }));

  app.route('/', pageRoutes());
  app.route('/api/v1', apiRoutes(store, { maxPending }));
  app.route('/admin', adminRoutes(store, { pin: adminPin, sessionSecret, secureCookie }));

  app.onError((err, c) => {
    if (err instanceof HTTPException) return err.getResponse();
    console.error(err);
    return c.json({ error: 'Lỗi máy chủ.' }, 500);
  });
  return app;
}
