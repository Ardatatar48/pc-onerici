import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { verifySignature, planEvent, candidateKeys } from '../supabase/functions/polar-webhook/index.ts';
import { jwtClaims } from '../supabase/functions/create-checkout/index.ts';

const body = JSON.stringify({ type: 'order.paid', data: { customer: { external_id: 'u1' }, total_amount: 499, currency: 'usd', subscription_id: 's1' } });
const now = 1_800_000_000;
const sign = (keyBytes, id, ts, b) => 'v1,' + createHmac('sha256', keyBytes).update(`${id}.${ts}.${b}`).digest('base64');
const headers = (sig, ts = now) => new Headers({ 'webhook-id': 'msg_1', 'webhook-timestamp': String(ts), 'webhook-signature': sig });

test('Standard Webhooks secret (whsec_ + base64) doğrulanır', async () => {
  const keyB64 = Buffer.from('0123456789abcdef0123456789abcdef').toString('base64');
  const secret = 'whsec_' + keyB64;
  const sig = sign(Buffer.from(keyB64, 'base64'), 'msg_1', now, body);
  assert.equal(await verifySignature(secret, headers(sig), body, now), true);
  assert.equal(await verifySignature(secret, headers(sig), body + ' ', now), false, 'değiştirilmiş gövde');
  assert.equal(await verifySignature(secret, headers(sig), body, now + 3600), false, 'eski zaman damgası');
  assert.equal(await verifySignature(secret, headers('v1,AAAA'), body, now), false, 'yanlış imza');
});

test('eski Polar HMAC secret (UTF-8 baytları) doğrulanır', async () => {
  const secret = 'whsec_eski-polar-secret!';
  const sig = sign(Buffer.from(secret, 'utf8'), 'msg_1', now, body);
  assert.equal(await verifySignature(secret, headers('v0,xyz ' + sig), body, now), true);
  assert.ok(candidateKeys(secret).length >= 1);
});

test('order.paid → ödeme bildirimi + aktif abonelik', () => {
  const p = planEvent(JSON.parse(body));
  assert.equal(p.userId, 'u1');
  assert.equal(p.notification.kind, 'payment');
  assert.match(p.notification.body, /4\.99 USD/);
  assert.equal(p.subscription.status, 'active');
});

test('subscription olayları durumu günceller', () => {
  const ev = (type, extra = {}) => planEvent({ type, data: { id: 's1', status: 'active', customer: { external_id: 'u1' }, current_period_end: '2027-01-17T00:00:00Z', ...extra } });
  assert.equal(ev('subscription.active').subscription.status, 'active');
  assert.equal(ev('subscription.canceled', { cancel_at_period_end: true }).subscription.cancel_at_period_end, true);
  assert.equal(ev('subscription.revoked', { status: 'canceled' }).subscription.status, 'revoked');
  assert.equal(planEvent({ type: 'order.paid', data: {} }).userId, null, 'kullanıcısız olay');
  assert.equal(planEvent({ type: 'checkout.updated', data: { metadata: { user_id: 'u2' } } }).subscription, null);
});

test('JWT içinden aal okunur', () => {
  const payload = Buffer.from(JSON.stringify({ sub: 'u1', aal: 'aal2' })).toString('base64url');
  assert.equal(jwtClaims(`x.${payload}.y`).aal, 'aal2');
  assert.deepEqual(jwtClaims('bozuk'), {});
});
