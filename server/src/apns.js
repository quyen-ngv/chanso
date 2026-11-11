// Gửi thông báo qua Apple Push Notification service (HTTP/2, xác thực bằng khoá .p8 dạng JWT ES256).
// https://developer.apple.com/documentation/usernotifications/sending-notification-requests-to-apns
import http2 from 'node:http2';
import { createPrivateKey, sign } from 'node:crypto';

const HOSTS = { production: 'https://api.push.apple.com', sandbox: 'https://api.sandbox.push.apple.com' };
const b64url = (v) => Buffer.from(typeof v === 'string' ? v : JSON.stringify(v)).toString('base64url');

/**
 * createApns({ keyPem, keyId, teamId, topic }) → { send(token, environment, { payload, pushType, priority }) }.
 * send trả { ok, status, reason }; status 410 hoặc reason BadDeviceToken/Unregistered nghĩa là token đã chết.
 */
export function createApns({ keyPem, keyId, teamId, topic, log = console, hosts = HOSTS }) {
  const key = createPrivateKey(keyPem);
  let jwt = null;
  let jwtAt = 0;
  // Apple muốn token JWT dùng lại 20–60 phút, không tạo mới mỗi lần gửi.
  const bearer = () => {
    const now = Math.floor(Date.now() / 1000);
    if (!jwt || now - jwtAt > 40 * 60) {
      const head = `${b64url({ alg: 'ES256', kid: keyId })}.${b64url({ iss: teamId, iat: now })}`;
      const sig = sign('sha256', Buffer.from(head), { key, dsaEncoding: 'ieee-p1363' });
      jwt = `${head}.${sig.toString('base64url')}`;
      jwtAt = now;
    }
    return jwt;
  };

  const sessions = new Map();
  const session = (env) => {
    let s = sessions.get(env);
    if (!s || s.closed || s.destroyed) {
      s = http2.connect(hosts[env] ?? hosts.production);
      s.on('error', (e) => log.warn(`APNs ${env}: ${e.message}`));
      // Không unref: tiến trình phải đợi Apple trả lời. Phiên rảnh 5 phút thì đóng, lần gửi sau mở lại.
      s.setTimeout(5 * 60_000, () => s.close());
      sessions.set(env, s);
    }
    return s;
  };

  function send(token, environment, { payload, pushType = 'alert', priority = pushType === 'background' ? 5 : 10, collapseId } = {}) {
    return new Promise((resolve) => {
      let req;
      try {
        req = session(environment).request({
          ':method': 'POST',
          ':path': `/3/device/${token}`,
          authorization: `bearer ${bearer()}`,
          'apns-topic': topic,
          'apns-push-type': pushType,
          'apns-priority': String(priority),
          ...(collapseId && { 'apns-collapse-id': collapseId }),
        });
      } catch (e) {
        resolve({ ok: false, status: 0, reason: e.message });
        return;
      }
      let status = 0;
      let body = '';
      req.setTimeout(15_000, () => req.close(http2.constants.NGHTTP2_CANCEL));
      req.on('response', (h) => (status = h[':status']));
      req.on('data', (d) => (body += d));
      req.on('end', () => {
        let reason = '';
        try {
          reason = body ? JSON.parse(body).reason ?? '' : '';
        } catch {}
        resolve({ ok: status === 200, status, reason });
      });
      req.on('error', (e) => resolve({ ok: false, status: 0, reason: e.message }));
      req.end(JSON.stringify(payload));
    });
  }

  return {
    send,
    close: () => sessions.forEach((s) => s.close()),
  };
}

/** Token không còn dùng được (gỡ app, tắt thông báo lâu…): nên xoá khỏi bảng devices. */
export const isDeadToken = (r) =>
  r.status === 410 || ['BadDeviceToken', 'Unregistered', 'DeviceTokenNotForTopic'].includes(r.reason);
