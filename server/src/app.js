import { Hono } from 'hono';
import { secureHeaders } from 'hono/secure-headers';
import { HTTPException } from 'hono/http-exception';
import { apiRoutes } from './api.js';
import { adminRoutes } from './admin.js';
import { pageRoutes } from './pages.js';
import { siteRoutes } from './site.js';
import { createStatsCache } from './statscache.js';
import { NO_EVENTS } from './moderation.js';
import { appStoreRoutes } from './appstore.js';
import { mergeEvents } from './push.js';

/**
 * Ghép ứng dụng. Tách khỏi index.js để kiểm thử không cần mở cổng.
 * telegram: kết quả createTelegram() (tuỳ chọn) — báo tin, webhook /telegram và Mini App /tg.
 * appStoreVerify: thay hàm kiểm chữ ký App Store (chỉ dùng trong kiểm thử).
 * adminPin: chỉ khi truyền vào mới có trang web /admin (đăng nhập PIN). Mặc định tắt, quản trị qua Telegram.
 * attest: { appId, rootPem } thay cho App Attest thật (chỉ dùng trong kiểm thử).
 * stats: createStatsCache() (tuỳ chọn); mặc định tính huy hiệu ngay trong tiến trình.
 * publicUrl: địa chỉ gốc công khai cho canonical và sitemap của các trang SEO.
 * push: kết quả createPush() (tuỳ chọn); có Telegram thì truyền push.events vào createTelegram({ extraEvents }) thay vì ở đây.
 */
export function createApp(store, { adminPin, sessionSecret, secureCookie = true, maxPending, telegram, appStoreVerify, attest, push, stats = createStatsCache(store), publicUrl } = {}) {
  const app = new Hono();
  const events = telegram?.events ?? mergeEvents(NO_EVENTS, push?.events);
  const strict = secureHeaders();
  // Mini App chạy trong khung của Telegram Web, nên /tg không gửi X-Frame-Options; chỉ cho Telegram nhúng.
  const framed = secureHeaders({
    xFrameOptions: false,
    contentSecurityPolicy: { frameAncestors: ["'self'", 'https://web.telegram.org', 'https://*.telegram.org'] },
  });
  app.use('*', (c, next) => (c.req.path === '/tg' || c.req.path.startsWith('/tg/') ? framed(c, next) : strict(c, next)));

  // Trang công khai cho máy tìm kiếm: hướng dẫn chặn số, danh sách cộng đồng, tra từng số (src/site.js).
  app.route('/', siteRoutes(store, publicUrl ? { base: publicUrl } : {}));
  app.get('/healthz', (c) => c.json({ ok: true }));

  const adminWeb = adminPin !== undefined;
  app.route('/', pageRoutes({ adminWeb, base: publicUrl?.replace(/\/$/, '') }));
  app.route('/api/v1', apiRoutes(store, { maxPending, events, attest, stats }));
  // Apple gọi khi có người mua/hoàn tiền; có bot Telegram thì báo tin.
  app.route('/appstore', appStoreRoutes({
    bundleId: 'buzz.livyatan.chanso',
    onEvent: (e) => telegram?.events.appStore(e),
    ...(appStoreVerify && { verify: appStoreVerify }),
  }));
  if (adminWeb) app.route('/admin', adminRoutes(store, { pin: adminPin, sessionSecret, secureCookie, events }));
  if (telegram) {
    app.route('/telegram', telegram.webhook);
    app.get('/tg/', telegram.page);
    app.route('/tg', telegram.miniApp);
  }

  app.onError((err, c) => {
    if (err instanceof HTTPException) return err.getResponse();
    console.error(err);
    return c.json({ error: 'Lỗi máy chủ.' }, 500);
  });
  return app;
}
