// Nhận App Store Server Notifications V2 (https://developer.apple.com/documentation/appstoreservernotifications)
// để báo Telegram khi có người mua hoặc hoàn tiền. Không lưu gì: kiểm chữ ký, đọc vài trường, báo tin rồi bỏ.
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { X509Certificate, verify as verifySig } from 'node:crypto';

/** SHA-256 của Apple Root CA - G3 (https://www.apple.com/certificateauthority/AppleRootCA-G3.cer). */
export const APPLE_ROOT_G3 = '63:34:3A:BF:B8:9A:6A:03:EB:B5:7E:9B:3F:5F:A7:BE:7C:4F:5C:75:6F:30:17:B3:A8:C4:88:C3:65:3E:91:79';
// Mã OID dạng DER: 1.2.840.113635.100.6.2.1 (chứng chỉ trung gian WWDR) và 1.2.840.113635.100.6.11.1 (chứng chỉ ký của App Store).
const OID_INTERMEDIATE = Buffer.from('060a2a864886f76364060201', 'hex');
const OID_LEAF = Buffer.from('060a2a864886f76364060b01', 'hex');

const b64url = (s) => Buffer.from(s, 'base64url');
const validAt = (cert, now) => new Date(cert.validFrom) <= now && now <= new Date(cert.validTo);

/**
 * Kiểm một JWS của App Store: chuỗi x5c [chứng chỉ ký, trung gian, gốc] phải về gốc Apple Root CA - G3,
 * đúng OID của Apple, còn hạn, và chữ ký ES256 đúng. Đúng thì trả payload, sai thì null.
 */
export function verifyAppleJws(jws, { rootFingerprint = APPLE_ROOT_G3, now = new Date() } = {}) {
  try {
    const parts = String(jws).split('.');
    if (parts.length !== 3) return null;
    const header = JSON.parse(b64url(parts[0]));
    if (header.alg !== 'ES256' || !Array.isArray(header.x5c) || header.x5c.length !== 3) return null;
    const [leaf, inter, root] = header.x5c.map((c) => new X509Certificate(Buffer.from(c, 'base64')));
    if (root.fingerprint256 !== rootFingerprint) return null;
    if (!inter.ca || !inter.checkIssued(root) || !inter.verify(root.publicKey)) return null;
    if (!leaf.checkIssued(inter) || !leaf.verify(inter.publicKey)) return null;
    if (!inter.raw.includes(OID_INTERMEDIATE) || !leaf.raw.includes(OID_LEAF)) return null;
    if (![leaf, inter, root].every((c) => validAt(c, now))) return null;
    const ok = verifySig('sha256', Buffer.from(`${parts[0]}.${parts[1]}`), { key: leaf.publicKey, dsaEncoding: 'ieee-p1363' }, b64url(parts[2]));
    return ok ? JSON.parse(b64url(parts[1])) : null;
  } catch {
    return null;
  }
}

/**
 * Đường /appstore/notifications. opts: { bundleId, onEvent(e), verify?, log? }.
 * onEvent nhận { type, subtype, environment, productId, price, currency, storefront, purchaseDate }
 * với type là ONE_TIME_CHARGE (mua), REFUND (hoàn tiền), REFUND_REVERSED hoặc TEST.
 */
export function appStoreRoutes({ bundleId, onEvent = () => {}, verify = verifyAppleJws, log = console }) {
  const app = new Hono();
  const limit = bodyLimit({ maxSize: 64 * 1024, onError: (c) => c.text('too large', 413) });
  app.post('/notifications', limit, async (c) => {
    let body;
    try {
      body = await c.req.json();
    } catch {
      return c.text('bad request', 400);
    }
    const n = verify(body?.signedPayload);
    if (!n) {
      log.warn('App Store: thông báo sai chữ ký, bỏ qua.');
      return c.text('bad signature', 400);
    }
    const data = n.data ?? {};
    if (data.bundleId !== bundleId) return c.text('ok');
    const tx = data.signedTransactionInfo ? verify(data.signedTransactionInfo) : null;
    if (data.signedTransactionInfo && !tx) {
      log.warn('App Store: giao dịch sai chữ ký, bỏ qua.');
      return c.text('bad signature', 400);
    }
    const known = ['ONE_TIME_CHARGE', 'REFUND', 'REFUND_REVERSED', 'TEST'];
    if (known.includes(n.notificationType)) {
      onEvent({
        type: n.notificationType,
        subtype: n.subtype ?? null,
        environment: data.environment ?? tx?.environment ?? null,
        productId: tx?.productId ?? null,
        price: typeof tx?.price === 'number' ? tx.price / 1000 : null,
        currency: tx?.currency ?? null,
        storefront: tx?.storefront ?? null,
        purchaseDate: tx?.purchaseDate ?? null,
      });
    }
    // Trả 200 để Apple không gửi lại.
    return c.text('ok');
  });
  return app;
}
