// Apple App Attest (https://developer.apple.com/documentation/devicecheck/validating-apps-that-connect-to-your-server):
// chứng minh bản gửi đến từ app Chanso thật trên một iPhone thật, để đếm số máy khác nhau đã báo một dãy
// và tin được dấu "từ ảnh chụp" mà app gắn vào. Không chứng minh được ảnh chụp là thật.
//
// Luồng: app xin challenge → tạo khoá trong chip bảo mật → attestKey (Apple ký chứng chỉ cho khoá) → POST /attest.
// Mỗi lần gửi sau đó app ký SHA-256 của body bằng khoá đó (assertion), máy chủ kiểm bằng khoá công khai đã lưu.
import { X509Certificate, createHash, createPublicKey, randomBytes, verify as verifySig } from 'node:crypto';

/** Apple App Attestation Root CA (https://www.apple.com/certificateauthority/Apple_App_Attestation_Root_CA.pem),
 *  SHA-256 1C:B9:82:3B:A2:8B:A6:AD:2D:33:A0:06:94:1D:E2:AE:4F:51:3E:F1:D4:E8:31:B9:F7:E0:FA:7B:62:42:C9:32, hết hạn 2045. */
export const APPLE_APP_ATTEST_ROOT = `-----BEGIN CERTIFICATE-----
MIICITCCAaegAwIBAgIQC/O+DvHN0uD7jG5yH2IXmDAKBggqhkjOPQQDAzBSMSYw
JAYDVQQDDB1BcHBsZSBBcHAgQXR0ZXN0YXRpb24gUm9vdCBDQTETMBEGA1UECgwK
QXBwbGUgSW5jLjETMBEGA1UECAwKQ2FsaWZvcm5pYTAeFw0yMDAzMTgxODMyNTNa
Fw00NTAzMTUwMDAwMDBaMFIxJjAkBgNVBAMMHUFwcGxlIEFwcCBBdHRlc3RhdGlv
biBSb290IENBMRMwEQYDVQQKDApBcHBsZSBJbmMuMRMwEQYDVQQIDApDYWxpZm9y
bmlhMHYwEAYHKoZIzj0CAQYFK4EEACIDYgAERTHhmLW07ATaFQIEVwTtT4dyctdh
NbJhFs/Ii2FdCgAHGbpphY3+d8qjuDngIN3WVhQUBHAoMeQ/cLiP1sOUtgjqK9au
Yen1mMEvRq9Sk3Jm5X8U62H+xTD3FE9TgS41o0IwQDAPBgNVHRMBAf8EBTADAQH/
MB0GA1UdDgQWBBSskRBTM72+aEH/pwyp5frq5eWKoTAOBgNVHQ8BAf8EBAMCAQYw
CgYIKoZIzj0EAwMDaAAwZQIwQgFGnByvsiVbpTKwSga0kP0e8EeDS4+sQmTvb7vn
53O5+FRXgeLhpJ06ysC5PrOyAjEAp5U4xDgEgllF7En3VcE3iexZZtKeYnpqtijV
oyFraWVIyd/dganmrduC1bmTBGwD
-----END CERTIFICATE-----`;

/** App ID = Team ID + bundle id; authData.rpIdHash phải bằng SHA-256 của chuỗi này. */
export const CHANSO_APP_ID = '46G9SW9UYL.buzz.livyatan.chanso';

// OID 1.2.840.113635.100.8.2 (chứa nonce) dạng DER, rồi phần đầu giá trị: SEQUENCE { [1] { OCTET STRING(32) } }.
const OID_NONCE = Buffer.from('06092a864886f763640802', 'hex');
const NONCE_PREFIX = Buffer.from('a1220420', 'hex');
const AAGUID_PROD = Buffer.concat([Buffer.from('appattest'), Buffer.alloc(7)]);
const AAGUID_DEV = Buffer.from('appattestdevelop');

const sha256 = (...parts) => {
  const h = createHash('sha256');
  for (const p of parts) h.update(p);
  return h.digest();
};

// ---------------- CBOR (chỉ phần App Attest dùng) ----------------

/** Giải mã CBOR: số nguyên, chuỗi byte, chuỗi chữ, mảng, map. Ném lỗi nếu gặp kiểu khác hoặc thiếu byte. */
export function decodeCbor(buf) {
  let i = 0;
  const need = (n) => {
    if (i + n > buf.length) throw new Error('cbor: thiếu dữ liệu');
  };
  const len = (info) => {
    if (info < 24) return info;
    const n = { 24: 1, 25: 2, 26: 4, 27: 8 }[info];
    if (!n) throw new Error('cbor: độ dài không hỗ trợ');
    need(n);
    const v = n === 8 ? Number(buf.readBigUInt64BE(i)) : buf.readUIntBE(i, n);
    i += n;
    return v;
  };
  const item = (depth = 0) => {
    if (depth > 16) throw new Error('cbor: lồng quá sâu');
    need(1);
    const b = buf[i++];
    const major = b >> 5;
    const n = len(b & 31);
    switch (major) {
      case 0: return n;
      case 1: return -1 - n;
      case 2: need(n); i += n; return buf.subarray(i - n, i);
      case 3: need(n); i += n; return buf.subarray(i - n, i).toString('utf8');
      case 4: return Array.from({ length: n }, () => item(depth + 1));
      case 5: {
        const m = new Map();
        for (let k = 0; k < n; k++) m.set(item(depth + 1), item(depth + 1));
        return m;
      }
      default: throw new Error('cbor: kiểu không hỗ trợ');
    }
  };
  return item();
}

/** authData: rpIdHash(32) flags(1) counter(4) [aaguid(16) credIdLen(2) credId …]. */
function parseAuthData(a) {
  if (!Buffer.isBuffer(a) || a.length < 37) throw new Error('authData ngắn');
  const out = { rpIdHash: a.subarray(0, 32), flags: a[32], counter: a.readUInt32BE(33) };
  if (a.length >= 55) {
    out.aaguid = a.subarray(37, 53);
    const n = a.readUInt16BE(53);
    out.credentialId = a.subarray(55, 55 + n);
  }
  return out;
}

const validAt = (cert, now) => new Date(cert.validFrom) <= now && now <= new Date(cert.validTo);

/** Khoá công khai EC P-256 dạng điểm không nén 04‖x‖y (keyId = SHA-256 của chuỗi này). */
function rawPublicKey(keyObject) {
  const jwk = keyObject.export({ format: 'jwk' });
  return Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')]);
}

/**
 * Kiểm attestation (lần đăng ký khoá). clientDataHash = SHA-256 của challenge mà app đã nhận.
 * Đúng thì trả { publicKey (PEM), environment }, sai thì ném lỗi kèm lý do.
 */
export function verifyAttestation({ keyId, attestation, clientDataHash, appId = CHANSO_APP_ID, rootPem = APPLE_APP_ATTEST_ROOT, now = new Date() }) {
  const keyIdBuf = Buffer.from(keyId, 'base64');
  if (keyIdBuf.length !== 32) throw new Error('keyId sai độ dài');
  const att = decodeCbor(Buffer.from(attestation, 'base64'));
  if (!(att instanceof Map) || att.get('fmt') !== 'apple-appattest') throw new Error('fmt sai');
  const x5c = att.get('attStmt')?.get?.('x5c');
  if (!Array.isArray(x5c) || x5c.length < 2) throw new Error('thiếu x5c');
  const [cred, inter] = x5c.map((d) => new X509Certificate(d));
  const root = new X509Certificate(rootPem);
  if (!inter.checkIssued(root) || !inter.verify(root.publicKey)) throw new Error('chứng chỉ trung gian không thuộc Apple');
  if (!cred.checkIssued(inter) || !cred.verify(inter.publicKey)) throw new Error('chứng chỉ khoá không thuộc Apple');
  if (![cred, inter, root].every((c) => validAt(c, now))) throw new Error('chứng chỉ hết hạn');

  const authData = att.get('authData');
  const nonce = sha256(authData, clientDataHash);
  const at = cred.raw.indexOf(OID_NONCE);
  const p = at < 0 ? -1 : cred.raw.indexOf(NONCE_PREFIX, at);
  if (p < 0 || !cred.raw.subarray(p + 4, p + 36).equals(nonce)) throw new Error('nonce sai');

  const pub = rawPublicKey(cred.publicKey);
  if (!sha256(pub).equals(keyIdBuf)) throw new Error('khoá không khớp keyId');
  const ad = parseAuthData(authData);
  if (!ad.rpIdHash.equals(sha256(appId))) throw new Error('không phải app Chanso');
  if (ad.counter !== 0) throw new Error('bộ đếm phải bằng 0');
  const environment = ad.aaguid?.equals(AAGUID_PROD) ? 'production' : ad.aaguid?.equals(AAGUID_DEV) ? 'development' : null;
  if (!environment) throw new Error('aaguid sai');
  if (!ad.credentialId?.equals(keyIdBuf)) throw new Error('credentialId không khớp keyId');
  return { publicKey: cred.publicKey.export({ type: 'spki', format: 'pem' }), environment };
}

/**
 * Kiểm assertion (mỗi lần gửi). clientDataHash = SHA-256 của đúng các byte body.
 * Đúng thì trả bộ đếm mới (phải lớn hơn bộ đếm đã lưu, máy chủ tự so), sai thì ném lỗi.
 */
export function verifyAssertion({ assertion, clientDataHash, publicKey, appId = CHANSO_APP_ID }) {
  const a = decodeCbor(Buffer.from(assertion, 'base64'));
  if (!(a instanceof Map)) throw new Error('assertion sai');
  const signature = a.get('signature');
  const authData = a.get('authenticatorData');
  if (!Buffer.isBuffer(signature) || !Buffer.isBuffer(authData)) throw new Error('assertion thiếu trường');
  const nonce = sha256(authData, clientDataHash);
  // Chip bảo mật ký ECDSA-SHA256 trên nonce (tức là băm nonce thêm một lần trong lúc ký).
  if (!verifySig('sha256', nonce, createPublicKey(publicKey), signature)) throw new Error('chữ ký sai');
  const ad = parseAuthData(authData);
  if (!ad.rpIdHash.equals(sha256(appId))) throw new Error('không phải app Chanso');
  return ad.counter;
}

/** Mã máy ghi vào bảng reports: rút từ keyId, không lưu keyId vào thống kê. */
export const deviceTag = (keyId) => sha256('chanso-device:', keyId).toString('base64url').slice(0, 22);

/** Challenge dùng một lần, giữ trong bộ nhớ (khởi động lại thì app xin cái mới). */
export function challengeStore({ ttlMs = 5 * 60_000, max = 20_000, now = () => Date.now() } = {}) {
  const map = new Map();
  const sweep = () => {
    const t = now();
    for (const [k, exp] of map) if (exp < t) map.delete(k);
  };
  return {
    issue() {
      if (map.size >= max) sweep();
      if (map.size >= max) map.delete(map.keys().next().value);
      const c = randomBytes(32).toString('base64url');
      map.set(c, now() + ttlMs);
      return c;
    },
    /** true nếu challenge còn hạn và chưa dùng; dùng xong là bỏ. */
    consume(c) {
      const exp = typeof c === 'string' ? map.get(c) : undefined;
      if (exp === undefined) return false;
      map.delete(c);
      return exp >= now();
    },
  };
}
