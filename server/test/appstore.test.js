import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { X509Certificate, createPrivateKey, sign } from 'node:crypto';
import { openDb } from '../src/db.js';
import { createApp } from '../src/app.js';
import { createTelegram } from '../src/telegram.js';
import { verifyAppleJws } from '../src/appstore.js';

// Chuỗi chứng chỉ thử (tạo bằng openssl, có đúng OID của Apple), thay cho Apple Root CA - G3.
const dir = new URL('./fixtures/appstore/', import.meta.url);
const pem = (f) => readFileSync(new URL(f, dir));
const der = (f) => new X509Certificate(pem(f)).raw.toString('base64');
const ROOT = new X509Certificate(pem('root.pem')).fingerprint256;
const leafKey = createPrivateKey(pem('leaf.key'));
const opts = { rootFingerprint: ROOT };

function jws(payload, { leaf = 'leaf.pem', key = leafKey } = {}) {
  const h = Buffer.from(JSON.stringify({ alg: 'ES256', x5c: [der(leaf), der('inter.pem'), der('root.pem')] })).toString('base64url');
  const p = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const s = sign('sha256', Buffer.from(`${h}.${p}`), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  return `${h}.${p}.${s}`;
}

const tx = { productId: 'buzz.livyatan.chanso.full', price: 130000000, currency: 'VND', storefront: 'VNM', environment: 'Production' };
const notification = (type, { bundleId = 'buzz.livyatan.chanso', transaction = tx } = {}) => ({
  notificationType: type,
  data: { bundleId, environment: transaction.environment, signedTransactionInfo: jws(transaction) },
});

test('verifyAppleJws: đúng chuỗi và chữ ký thì nhận, còn lại thì không', () => {
  assert.deepEqual(verifyAppleJws(jws({ a: 1 }), opts), { a: 1 });
  assert.equal(verifyAppleJws(jws({ a: 1 })), null, 'gốc không phải Apple Root CA - G3');
  assert.equal(verifyAppleJws(jws({ a: 1 }, { leaf: 'leaf-nooid.pem' }), opts), null, 'thiếu OID của App Store');
  const [h, , s] = jws({ a: 1 }).split('.');
  assert.equal(verifyAppleJws(`${h}.${Buffer.from('{"a":2}').toString('base64url')}.${s}`, opts), null, 'sửa nội dung');
  assert.equal(verifyAppleJws(jws({ a: 1 }), { ...opts, now: new Date('2200-01-01') }), null, 'hết hạn');
  assert.equal(verifyAppleJws('x.y.z', opts), null);
  assert.equal(verifyAppleJws(undefined, opts), null);
});

function setup() {
  const store = openDb(':memory:');
  const calls = [];
  const call = async (method, params) => (calls.push({ method, params }), { message_id: 1 });
  const telegram = createTelegram(store, { token: '1:T', adminIds: [1111], publicUrl: 'https://t.example', call, log: { info() {}, warn() {} } });
  const app = createApp(store, { telegram, appStoreVerify: (j) => verifyAppleJws(j, opts) });
  const post = (body) =>
    app.request('/appstore/notifications', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return { telegram, calls, post };
}

test('mua thành công thì báo Telegram kèm giá và nước', async () => {
  const { telegram, calls, post } = setup();
  const r = await post({ signedPayload: jws(notification('ONE_TIME_CHARGE')) });
  assert.equal(r.status, 200);
  await telegram.idle();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].params.chat_id, 1111);
  assert.match(calls[0].params.text, /Có người mua Chanso/);
  assert.match(calls[0].params.text, /130\.000/);
  assert.match(calls[0].params.text, /VNM/);
  assert.doesNotMatch(calls[0].params.text, /Sandbox/);
});

test('hoàn tiền và sandbox được ghi rõ; app khác hay loại khác thì im', async () => {
  const { telegram, calls, post } = setup();
  await post({ signedPayload: jws(notification('REFUND', { transaction: { ...tx, environment: 'Sandbox', price: 4990, currency: 'USD', storefront: 'USA' } })) });
  await post({ signedPayload: jws(notification('ONE_TIME_CHARGE', { bundleId: 'other.app' })) });
  await post({ signedPayload: jws(notification('CONSUMPTION_REQUEST')) });
  await telegram.idle();
  assert.equal(calls.length, 1);
  assert.match(calls[0].params.text, /hoàn tiền/);
  assert.match(calls[0].params.text, /4,99/);
  assert.match(calls[0].params.text, /Sandbox/);
});

test('sai chữ ký thì trả 400 và không báo', async () => {
  const { telegram, calls, post } = setup();
  const bad = jws(notification('ONE_TIME_CHARGE'), { leaf: 'leaf-nooid.pem' });
  assert.equal((await post({ signedPayload: bad })).status, 400);
  const fakeTx = { notificationType: 'ONE_TIME_CHARGE', data: { bundleId: 'buzz.livyatan.chanso', signedTransactionInfo: 'a.b.c' } };
  assert.equal((await post({ signedPayload: jws(fakeTx) })).status, 400);
  assert.equal((await post({})).status, 400);
  await telegram.idle();
  assert.equal(calls.length, 0);
});

test('thông báo thử của Apple (TEST, không có giao dịch) vẫn báo', async () => {
  const { telegram, calls, post } = setup();
  const r = await post({ signedPayload: jws({ notificationType: 'TEST', data: { bundleId: 'buzz.livyatan.chanso', environment: 'Sandbox' } }) });
  assert.equal(r.status, 200);
  await telegram.idle();
  assert.match(calls[0].params.text, /thông báo thử/);
});
