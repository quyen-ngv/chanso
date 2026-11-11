// Tag, huy hiệu xác minh và Apple App Attest (chứng chỉ giả tạo bằng openssl lúc chạy).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDb } from '../src/db.js';
import { createApp } from '../src/app.js';
import { decodeCbor } from '../src/appattest.js';
import { parseSources } from '../src/tags.js';

const APP_ID = 'TEAM123456.test.chanso';
const sha256 = (...p) => p.reduce((h, x) => h.update(x), createHash('sha256')).digest();

// ---- CBOR encoder tối thiểu cho dữ liệu giả ----
function head(major, n) {
  if (n < 24) return Buffer.from([(major << 5) | n]);
  if (n < 256) return Buffer.from([(major << 5) | 24, n]);
  const b = Buffer.alloc(3);
  b[0] = (major << 5) | 25;
  b.writeUInt16BE(n, 1);
  return b;
}
function cbor(v) {
  if (Buffer.isBuffer(v)) return Buffer.concat([head(2, v.length), v]);
  if (typeof v === 'string') return Buffer.concat([head(3, Buffer.byteLength(v)), Buffer.from(v)]);
  if (Array.isArray(v)) return Buffer.concat([head(4, v.length), ...v.map(cbor)]);
  const e = Object.entries(v);
  return Buffer.concat([head(5, e.length), ...e.flatMap(([k, x]) => [cbor(k), cbor(x)])]);
}

let openssl = true;
try {
  execFileSync('openssl', ['version']);
} catch {
  openssl = false;
}

/** Gốc + trung gian giả, mỗi lần chạy tạo mới. */
function fakeCa() {
  const dir = mkdtempSync(join(tmpdir(), 'chanso-attest-'));
  const f = (n) => join(dir, n);
  const run = (...a) => execFileSync('openssl', a, { stdio: 'pipe' });
  run('ecparam', '-name', 'secp384r1', '-genkey', '-noout', '-out', f('root.key'));
  run('req', '-x509', '-new', '-key', f('root.key'), '-subj', '/CN=Fake Root', '-days', '30', '-out', f('root.pem'),
    '-addext', 'basicConstraints=critical,CA:TRUE', '-addext', 'keyUsage=critical,keyCertSign');
  run('ecparam', '-name', 'secp384r1', '-genkey', '-noout', '-out', f('inter.key'));
  run('req', '-new', '-key', f('inter.key'), '-subj', '/CN=Fake Inter', '-out', f('inter.csr'));
  writeFileSync(f('inter.ext'), 'basicConstraints=critical,CA:TRUE\nkeyUsage=critical,keyCertSign\n');
  run('x509', '-req', '-in', f('inter.csr'), '-CA', f('root.pem'), '-CAkey', f('root.key'), '-CAcreateserial',
    '-days', '30', '-extfile', f('inter.ext'), '-out', f('inter.pem'));
  return { dir, f, run, rootPem: readFileSync(f('root.pem'), 'utf8') };
}

/** Một "iPhone": khoá P-256 và chứng chỉ do trung gian giả ký, kèm nonce đúng như Apple làm. */
function fakeDevice(ca, challenge, { appId = APP_ID } = {}) {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const jwk = publicKey.export({ format: 'jwk' });
  const raw = Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')]);
  const keyId = sha256(raw);
  const len = Buffer.alloc(2);
  len.writeUInt16BE(32);
  const authData = Buffer.concat([sha256(appId), Buffer.from([0x41]), Buffer.alloc(4), Buffer.from('appattestdevelop'), len, keyId]);
  const nonce = sha256(authData, sha256(challenge));
  const tag = Math.random().toString(36).slice(2);
  writeFileSync(ca.f(`${tag}.key`), privateKey.export({ type: 'pkcs8', format: 'pem' }));
  ca.run('req', '-new', '-key', ca.f(`${tag}.key`), '-subj', '/CN=Fake Device', '-out', ca.f(`${tag}.csr`));
  writeFileSync(ca.f(`${tag}.ext`), `1.2.840.113635.100.8.2=DER:3024a1220420${nonce.toString('hex')}\n`);
  ca.run('x509', '-req', '-in', ca.f(`${tag}.csr`), '-CA', ca.f('inter.pem'), '-CAkey', ca.f('inter.key'),
    '-CAcreateserial', '-days', '30', '-extfile', ca.f(`${tag}.ext`), '-outform', 'DER', '-out', ca.f(`${tag}.der`));
  const interDer = Buffer.from(
    readFileSync(ca.f('inter.pem'), 'utf8').replace(/-----[^-]+-----|\s/g, ''),
    'base64',
  );
  const attestation = cbor({
    fmt: 'apple-appattest',
    attStmt: { x5c: [readFileSync(ca.f(`${tag}.der`)), interDer], receipt: Buffer.alloc(0) },
    authData,
  });
  let counter = 0;
  return {
    keyId: keyId.toString('base64'),
    attestation: attestation.toString('base64'),
    /** Ký body như DCAppAttestService.generateAssertion. */
    assert(body, { appId: aid = appId, bump = true } = {}) {
      if (bump) counter++;
      const c = Buffer.alloc(4);
      c.writeUInt32BE(counter);
      const ad = Buffer.concat([sha256(aid), Buffer.from([0x01]), c]);
      const signature = sign('sha256', sha256(ad, sha256(body)), privateKey);
      return cbor({ signature, authenticatorData: ad }).toString('base64');
    },
  };
}

const json = (body, headers = {}) => ({ method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body });
const challengeOf = async (app) => (await (await app.request('/api/v1/attest/challenge')).json()).challenge;

async function register(app, ca) {
  const challenge = await challengeOf(app);
  const dev = fakeDevice(ca, challenge);
  const res = await app.request('/api/v1/attest', json(JSON.stringify({ keyId: dev.keyId, attestation: dev.attestation, challenge })));
  assert.equal(res.status, 200, await res.clone().text());
  return dev;
}

async function submit(app, dev, payload, { tamper = false } = {}) {
  const challenge = dev ? await challengeOf(app) : undefined;
  const body = JSON.stringify({ countryCode: 'VN', appVersion: '1.4', ...payload, ...(challenge && { challenge }) });
  const headers = dev ? { 'x-chanso-key-id': dev.keyId, 'x-chanso-assertion': dev.assert(tamper ? body + ' ' : body) } : {};
  const res = await app.request('/api/v1/submissions', json(body, headers));
  assert.equal(res.status, 202);
  return res.json();
}

test('CBOR: map, mảng, chuỗi byte, số', () => {
  const v = decodeCbor(cbor({ a: [Buffer.from('xy'), 'z'], b: 'c' }));
  assert.equal(v.get('b'), 'c');
  assert.deepEqual(v.get('a')[0], Buffer.from('xy'));
  assert.throws(() => decodeCbor(Buffer.from([0x5a, 0, 0, 0, 9])), /thiếu/);
});

test('nguồn internet: "tiêu đề | url", chỉ http(s)', () => {
  assert.deepEqual(parseSources('Báo A | https://a.vn/x\nhttps://b.vn\n\n').sources, [
    { title: 'Báo A', url: 'https://a.vn/x' },
    { title: 'b.vn', url: 'https://b.vn/' },
  ]);
  assert.match(parseSources('javascript:alert(1)').error, /http/);
  assert.match(parseSources('không phải link').error, /đường dẫn/);
});

test('bản gửi có tag và nguồn dãy; duyệt mang tag sang danh sách', async () => {
  const store = openDb(':memory:');
  const app = createApp(store);
  await submit(app, null, {
    name: 'Bảo hiểm',
    patterns: ['0241234xxx', '0912345678'],
    tags: ['insurance', 'la-la', 'INSURANCE'],
    origins: { '0241 234 xxx': 'scan', '0912345678': 'hack' },
  });
  const [sub] = store.pendingSubmissions();
  assert.deepEqual(sub.tags, ['insurance']);
  assert.deepEqual(sub.origins, { '0241234xxx': 'scan' });
  assert.equal(sub.verified, false);
  // App cũ: không có tags/origins.
  await submit(app, null, { name: 'Cũ', patterns: ['0281234xxx'] });
  assert.deepEqual(store.pendingSubmissions()[1].tags, []);

  const { resolveSubmission } = await import('../src/moderation.js');
  const r = resolveSubmission(store, sub.id, { action: 'approve' });
  assert.deepEqual(r.list.tags, ['insurance']);
  const [l] = await (await app.request('/api/v1/lists?country=VN')).json();
  assert.deepEqual(l.tags, ['insurance']);
  assert.equal(l.reporters, 1);
  assert.equal(l.verified, 0);
});

test('App Attest: đăng ký khoá, gửi có chữ ký thì tính máy đã xác thực', { skip: !openssl && 'không có openssl' }, async () => {
  const ca = fakeCa();
  const store = openDb(':memory:');
  const app = createApp(store, { attest: { appId: APP_ID, rootPem: ca.rootPem } });

  const dev = await register(app, ca);
  assert.equal(store.getAttestKey(dev.keyId).environment, 'development');

  const a = await submit(app, dev, { name: 'Lừa đảo', patterns: ['0241234xxx'], tags: ['scam'], origins: { '0241234xxx': 'scan' } });
  assert.equal(a.verified, true);
  assert.equal(a.attestError, undefined);
  // Cùng máy gửi lần nữa (nội dung khác): vẫn chỉ là 1 máy, 1 người.
  const b = await submit(app, dev, { name: 'Lừa đảo 2', patterns: ['02412345678'], origins: { '02412345678': 'manual' } });
  assert.equal(b.verified, true);
  // Một người khác chưa xác thực.
  await submit(app, null, { name: 'Khác', patterns: ['0241234xxx', '0911111111'] }); // khác nội dung để không bị coi là bản gửi trùng

  const { resolveSubmission } = await import('../src/moderation.js');
  const first = store.pendingSubmissions()[0];
  assert.equal(first.verified, true);
  const { list } = resolveSubmission(store, first.id, { action: 'approve' });
  const d = await (await app.request(`/api/v1/lists/${list.id}?preview=1`)).json();
  assert.deepEqual(
    { reporters: d.reporters, verified: d.verified, scans: d.scans },
    { reporters: 2, verified: 1, scans: 1 },
  );
  assert.deepEqual(d.patternStats['0241234xxx'], { reporters: 2, verified: 1, scans: 1 });

  // Chữ ký không khớp body, khoá lạ, challenge dùng lại: vẫn nhận bản gửi nhưng không xác thực.
  assert.equal((await submit(app, dev, { name: 'X', patterns: ['0251234xxx'] }, { tamper: true })).attestError, 'invalid');
  const stranger = fakeDevice(ca, 'chưa đăng ký');
  assert.equal((await submit(app, stranger, { name: 'Y', patterns: ['0261234xxx'] })).attestError, 'unknown_key');
  const body = JSON.stringify({ countryCode: 'VN', name: 'Z', patterns: ['0271234xxx'], challenge: 'bịa' });
  const res = await app.request('/api/v1/submissions', json(body, { 'x-chanso-key-id': dev.keyId, 'x-chanso-assertion': dev.assert(body) }));
  assert.equal((await res.json()).attestError, 'challenge');

  // Ký lại với bộ đếm không tăng so với lần gửi thành công gần nhất (phát lại) bị từ chối.
  assert.equal((await submit(app, dev, { name: 'Q', patterns: ['0291234xxx'] })).verified, true);
  const challenge = await challengeOf(app);
  const body2 = JSON.stringify({ countryCode: 'VN', name: 'R', patterns: ['0281234xxx'], challenge });
  const replay = dev.assert(body2, { bump: false });
  const res2 = await app.request('/api/v1/submissions', json(body2, { 'x-chanso-key-id': dev.keyId, 'x-chanso-assertion': replay }));
  assert.equal((await res2.json()).attestError, 'invalid');
});

test('App Attest: từ chối attestation sai app, sai gốc, challenge dùng lại', { skip: !openssl && 'không có openssl' }, async () => {
  const ca = fakeCa();
  const store = openDb(':memory:');
  const app = createApp(store, { attest: { appId: APP_ID, rootPem: ca.rootPem } });
  const post = (o) => app.request('/api/v1/attest', json(JSON.stringify(o)));

  let challenge = await challengeOf(app);
  const wrongApp = fakeDevice(ca, challenge, { appId: 'OTHER.app' });
  let res = await post({ keyId: wrongApp.keyId, attestation: wrongApp.attestation, challenge });
  assert.equal(res.status, 400);
  assert.equal((await res.json()).code, 'attest_invalid');

  // Chứng chỉ thật của Apple (mặc định) không nhận chuỗi giả.
  const real = createApp(openDb(':memory:'));
  challenge = (await (await real.request('/api/v1/attest/challenge')).json()).challenge;
  const fake = fakeDevice(ca, challenge, { appId: '46G9SW9UYL.buzz.livyatan.chanso' });
  res = await real.request('/api/v1/attest', json(JSON.stringify({ keyId: fake.keyId, attestation: fake.attestation, challenge })));
  assert.match((await res.json()).error, /trung gian/);

  challenge = await challengeOf(app);
  const ok = fakeDevice(ca, challenge);
  assert.equal((await post({ keyId: ok.keyId, attestation: ok.attestation, challenge })).status, 200);
  res = await post({ keyId: ok.keyId, attestation: ok.attestation, challenge });
  assert.equal((await res.json()).code, 'challenge');
});

test('trang quản trị: sửa tag và nguồn web của danh sách', async () => {
  const store = openDb(':memory:');
  const l = store.createList({ name: 'A', countryCode: 'VN', patterns: ['0241234xxx'] });
  const { editList } = await import('../src/moderation.js');
  let r = editList(store, l.id, { action: 'save', name: 'A', patterns: '0241234xxx', tags: ['bank', 'loan'], sources: 'VnE | https://vnexpress.net/a' });
  assert.ok(r.ok);
  assert.deepEqual(r.list.tags, ['loan', 'bank']);
  assert.equal(r.list.sources[0].title, 'VnE');
  assert.equal(r.list.version, 1); // tag/nguồn đổi không làm app tải lại dãy số
  r = editList(store, l.id, { action: 'save', name: 'A', patterns: '0241234xxx', sources: 'ftp://x' });
  assert.equal(r.status, 422);
  // Không gửi tags/sources (Mini App) thì giữ nguyên.
  r = editList(store, l.id, { action: 'save', name: 'B', patterns: '0241234xxx' });
  assert.deepEqual(r.list.tags, ['loan', 'bank']);
  const app = createApp(store);
  const [s] = await (await app.request('/api/v1/lists?country=VN')).json();
  assert.equal(s.sourceCount, 1);
});
