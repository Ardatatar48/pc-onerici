import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { totpAt, verifyTotp, base32Encode, base32Decode, hashPassword, checkPassword } from '../server/security.js';
import { openStore } from '../server/store.js';
import { createApi } from '../server/api.js';
import { makeFakePolar, makePolar } from '../server/polar.js';

test('TOTP: RFC 6238 test vektörü (SHA1, T=59 → 94287082)', () => {
  const secret = base32Encode(Buffer.from('12345678901234567890'));
  assert.equal(totpAt(secret, Math.floor(59 / 30), 8), '94287082');
  assert.equal(totpAt(secret, Math.floor(1111111109 / 30), 8), '07081804');
  assert.equal(base32Decode(secret).toString(), '12345678901234567890');
});

test('TOTP: ±30 sn tolerans ve aynı kod ikinci kez kullanılamaz', () => {
  const s = base32Encode(Buffer.from('abcdefghijabcdefghij'));
  const now = 1_800_000_000_000, step = Math.floor(now / 30000);
  assert.equal(verifyTotp(s, totpAt(s, step - 1), -1, now), step - 1);
  assert.equal(verifyTotp(s, totpAt(s, step - 3), -1, now), null, '90 sn eski kod reddedilir');
  assert.equal(verifyTotp(s, totpAt(s, step), step, now), null, 'kullanılmış kod reddedilir');
});

test('parola özeti', () => {
  const h = hashPassword('gizli1234');
  assert.ok(checkPassword('gizli1234', h));
  assert.ok(!checkPassword('gizli12345', h));
  assert.notEqual(hashPassword('gizli1234'), h, 'her seferinde farklı tuz');
});

// --- API akışı: sahte istek/yanıt ---
function harness(polarImpl) {
  let clock = 1_800_000_000_000;
  const store = openStore(join(mkdtempSync(join(tmpdir(), 'pco-')), 'veri.json'));
  const polar = polarImpl || makeFakePolar(() => 'http://localhost:1');
  const api = createApi({ store, polar, now: () => clock });
  let cookie = '';
  const sseOut = [];
  async function call(method, url, body) {
    const req = { method, url, headers: { cookie }, on: () => {} };
    const res = { status: 0, headers: {}, out: '',
      setHeader(k, v) { this.headers[k] = v; }, writeHead(s, h) { this.status = s; Object.assign(this.headers, h || {}); },
      write(s) { sseOut.push(s); }, end(s) { this.out = s || ''; } };
    await api.handle(req, res, body);
    const sc = res.headers['Set-Cookie'];
    if (sc) cookie = sc.split(';')[0].endsWith('=') ? '' : sc.split(';')[0];
    return { status: res.status, json: res.out ? JSON.parse(res.out) : null };
  }
  return { api, store, polar, call, sseOut, tick: ms => { clock += ms; }, now: () => clock };
}

test('kayıt → 2FA kurulumu → ödeme → Polar onayı → Premium + bildirim', async () => {
  const h = harness();
  const { call } = h;
  assert.equal((await call('GET', '/api/state')).json.stage, 'signedOut');
  assert.equal((await call('POST', '/api/signup', { email: 'a@b.co', password: 'kisa' })).status, 400);
  assert.equal((await call('POST', '/api/signup', { email: 'arda@test.com', password: 'gizli1234' })).status, 200);
  assert.equal((await call('GET', '/api/state')).json.stage, 'needsEnroll');
  assert.equal((await call('GET', '/api/subscription')).status, 401, '2FA olmadan veri yok');

  const enr = (await call('POST', '/api/mfa/enroll')).json;
  assert.match(enr.uri, /^otpauth:\/\/totp\//);
  assert.equal((await call('POST', '/api/mfa/verify', { code: '000000' })).status, 401);
  const code = totpAt(enr.secret, Math.floor(h.now() / 30000));
  assert.equal((await call('POST', '/api/mfa/verify', { code })).status, 200);
  assert.equal((await call('GET', '/api/state')).json.stage, 'ready');

  // Polar ayarı: yanlış anahtar reddedilir, doğru anahtar ürünü otomatik oluşturur
  assert.equal((await call('POST', '/api/settings', { polarToken: 'yanlis' })).status, 502);
  const st = (await call('POST', '/api/settings', { polarToken: 'polar_oat_test' })).json;
  assert.equal(st.polarConfigured, true);
  assert.equal(st.productId, 'prod_test');

  // ücretsiz plan: en fazla 3 favori
  for (let i = 0; i < 3; i++) assert.equal((await call('POST', '/api/favorites', { item: { key: 'k' + i, title: 't', price: 1, url: 'javascript:x' } })).status, 200);
  assert.equal((await call('POST', '/api/favorites', { item: { key: 'k9' } })).status, 403);
  assert.equal((await call('GET', '/api/favorites')).json[0].item.url, '', 'https olmayan bağlantı kaydedilmez');

  const co = (await call('POST', '/api/checkout')).json;
  assert.match(co.url, /sahte-polar\/co_1$/);
  await h.api.poll();
  assert.equal((await call('GET', '/api/subscription')).json, null, 'ödeme yapılmadan Premium yok');
  h.polar.pay(co.id);
  await h.api.poll();
  const sub = (await call('GET', '/api/subscription')).json;
  assert.equal(sub.status, 'active');
  const notifs = (await call('GET', '/api/notifications')).json;
  assert.equal(notifs[0].kind, 'payment');
  assert.match(notifs[0].body, /4\.99 USD/);
  assert.equal((await call('POST', '/api/checkout')).status, 409, 'zaten premium');
  assert.equal((await call('POST', '/api/favorites', { item: { key: 'k9' } })).status, 200, 'premiumda sınır yok');

  // fiyat geçmişi
  await call('POST', '/api/prices', { rows: [{ product_key: 'tr:1', price: 50000 }] });
  h.tick(3 * 864e5);
  await call('POST', '/api/prices', { rows: [{ product_key: 'tr:1', price: 47000 }] });
  const hist = (await call('POST', '/api/prices/history', { keys: ['tr:1'] })).json;
  assert.deepEqual(hist['tr:1'].map(x => x.price), [50000, 47000]);

  // çıkış → giriş → 2FA kodu tekrar istenir
  await call('POST', '/api/logout');
  assert.equal((await call('GET', '/api/state')).json.stage, 'signedOut');
  assert.equal((await call('POST', '/api/login', { email: 'arda@test.com', password: 'yanlis123' })).status, 401);
  assert.equal((await call('POST', '/api/login', { email: 'ARDA@test.com', password: 'gizli1234' })).status, 200);
  assert.equal((await call('GET', '/api/state')).json.stage, 'needsVerify');
  h.tick(60000);
  const code2 = totpAt(enr.secret, Math.floor(h.now() / 30000));
  assert.equal((await call('POST', '/api/mfa/verify', { code: code2 })).status, 200);
  assert.equal((await call('POST', '/api/mfa/verify', { code: code2 })).status, 401, 'aynı kod tekrar kullanılamaz');
  assert.equal((await call('GET', '/api/subscription')).json.status, 'active', 'Premium kalıcı');
  h.api.stop();
});

test('çok fazla hatalı giriş geçici olarak engellenir', async () => {
  const h = harness();
  await h.call('POST', '/api/signup', { email: 'x@y.co', password: 'gizli1234' });
  await h.call('POST', '/api/logout');
  for (let i = 0; i < 5; i++) await h.call('POST', '/api/login', { email: 'x@y.co', password: 'yanlis999' });
  assert.equal((await h.call('POST', '/api/login', { email: 'x@y.co', password: 'gizli1234' })).status, 429);
  h.tick(61000);
  assert.equal((await h.call('POST', '/api/login', { email: 'x@y.co', password: 'gizli1234' })).status, 200);
  h.api.stop();
});

test('gerçek Polar istemcisi doğru istekleri gönderir', async () => {
  const sent = [];
  const fake = async (url, opt) => { sent.push({ url, ...opt, body: opt.body && JSON.parse(opt.body) });
    return { ok: true, status: 201, json: async () => ({ id: 'x', url: 'https://sandbox.polar.sh/checkout/x' }) }; };
  const p = makePolar(fake);
  await p.createProduct('tok');
  await p.createCheckout('tok', { productId: 'prod1', user: { id: 'u1', email: 'a@b.co' } });
  assert.equal(sent[0].url, 'https://sandbox-api.polar.sh/v1/products/');
  assert.equal(sent[0].body.recurring_interval, 'month');
  assert.equal(sent[0].body.prices[0].price_amount, 499);
  assert.equal(sent[1].url, 'https://sandbox-api.polar.sh/v1/checkouts/');
  assert.deepEqual(sent[1].body.products, ['prod1']);
  assert.equal(sent[1].body.external_customer_id, 'u1');
  assert.equal(sent[1].headers.Authorization, 'Bearer tok');
  assert.equal(sent[1].headers['Polar-Version'], '2026-10');
  const bad = makePolar(async () => ({ ok: false, status: 401, json: async () => ({}) }));
  await assert.rejects(bad.check('x'), /anahtarı geçersiz/);
});
