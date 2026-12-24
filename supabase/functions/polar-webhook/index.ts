// Supabase Edge Function: polar-webhook
// Polar ödeme/abonelik olaylarını alır, imzayı doğrular, aboneliği günceller ve
// kullanıcıya uygulama içi bildirim yazar. Uygulama bu değişiklikleri Realtime ile anında görür.
//
// Gerekli secret: POLAR_WEBHOOK_SECRET (Polar'da webhook oluştururken verilen whsec_… değeri)
// Bu fonksiyonda "Verify JWT" KAPALI olmalı (Polar JWT göndermez; güvenlik imza ile sağlanır).

const enc = new TextEncoder();

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function bytesToB64(bytes: ArrayBuffer | Uint8Array): string {
  let s = '';
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s);
}
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

// İmza anahtarı adayları:
//  1) Standard Webhooks (8 Eylül 2026 ve sonrası oluşturulan secret'lar): "whsec_" sonrası base64 çözülür
//  2) Eski Polar HMAC: tüm "whsec_…" metninin UTF-8 baytları
export function candidateKeys(secret: string): Uint8Array[] {
  const keys: Uint8Array[] = [];
  const body = secret.startsWith('whsec_') ? secret.slice(6) : secret;
  try { const k = b64ToBytes(body); if (k.length >= 16) keys.push(k); } catch { /* base64 değil */ }
  keys.push(enc.encode(secret));
  return keys;
}

async function hmacB64(keyBytes: Uint8Array, content: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', keyBytes as BufferSource, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return bytesToB64(await crypto.subtle.sign('HMAC', key, enc.encode(content)));
}

// Standard Webhooks: imza = base64(HMAC-SHA256(key, `${id}.${timestamp}.${body}`)), başlıkta "v1,<imza>"
export async function verifySignature(secret: string, headers: Headers, rawBody: string, nowSec = Math.floor(Date.now() / 1000)): Promise<boolean> {
  const id = headers.get('webhook-id');
  const ts = headers.get('webhook-timestamp');
  const sigHeader = headers.get('webhook-signature');
  if (!id || !ts || !sigHeader) return false;
  if (Math.abs(nowSec - Number(ts)) > 300) return false; // 5 dakikadan eski/ileri: tekrar oynatma koruması
  const given = sigHeader.split(' ').map((s) => s.split(',')).filter(([v]) => v === 'v1').map(([, sig]) => sig);
  for (const key of candidateKeys(secret)) {
    const expected = await hmacB64(key, `${id}.${ts}.${rawBody}`);
    if (given.some((sig) => sig && safeEqual(sig, expected))) return true;
  }
  return false;
}

const fmtMoney = (cents: number | string | undefined, cur?: string) => `${(Number(cents || 0) / 100).toFixed(2)} ${(cur || 'usd').toUpperCase()}`;

// Olayı veritabanı işlemlerine çevirir (test edilebilsin diye ayrı)
// deno-lint-ignore no-explicit-any
export function planEvent(event: any) {
  const d = event?.data || {};
  const userId = d.customer?.external_id || d.metadata?.user_id || d.customer?.metadata?.user_id || null;
  if (!userId) return { userId: null, subscription: null, notification: null };
  // deno-lint-ignore no-explicit-any
  let subscription: any = null, notification: any = null;
  const t = event.type || '';

  if (t.startsWith('subscription.')) {
    subscription = {
      user_id: userId,
      status: t === 'subscription.revoked' ? 'revoked' : (d.status || 'active'),
      polar_subscription_id: d.id ?? null,
      product_id: d.product_id ?? d.product?.id ?? null,
      current_period_end: d.current_period_end ?? null,
      cancel_at_period_end: !!d.cancel_at_period_end,
      updated_at: new Date().toISOString(),
    };
    if (t === 'subscription.canceled')
      notification = { kind: 'warn', title: 'Abonelik iptal edildi', body: 'Dönem sonuna kadar Premium özellikler açık kalır.' };
    if (t === 'subscription.revoked')
      notification = { kind: 'warn', title: 'Premium sona erdi', body: 'Aboneliğin bitti. İstediğin zaman yeniden başlatabilirsin.' };
    if (t === 'subscription.uncanceled')
      notification = { kind: 'success', title: 'Abonelik devam ediyor', body: 'İptal geri alındı.' };
  } else if (t === 'order.paid') {
    notification = {
      kind: 'payment',
      title: 'Ödeme alındı ✓',
      body: `${fmtMoney(d.total_amount ?? d.amount, d.currency)} ödemen onaylandı. Premium üyeliğin aktif!`,
    };
    // Abonelik olayı geç gelirse bile kullanıcı hemen Premium görsün
    if (d.subscription_id) subscription = {
      user_id: userId, status: 'active', polar_subscription_id: d.subscription_id,
      product_id: d.product_id ?? d.product?.id ?? null, updated_at: new Date().toISOString(),
    };
  }
  return { userId, subscription, notification };
}

function adminKey(): string | undefined {
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (legacy) return legacy;
  try { return JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default; } catch { return undefined; }
}

export async function handler(req: Request): Promise<Response> {
  if (req.method !== 'POST') return new Response('Sadece POST', { status: 405 });
  const raw = await req.text();
  const secret = Deno.env.get('POLAR_WEBHOOK_SECRET') || '';
  if (!secret || !(await verifySignature(secret, req.headers, raw))) {
    console.warn('Geçersiz webhook imzası');
    return new Response('Geçersiz imza', { status: 403 });
  }
  const event = JSON.parse(raw);
  const { createClient } = await import('npm:@supabase/supabase-js@2');
  const db = createClient(Deno.env.get('SUPABASE_URL')!, adminKey()!, { auth: { persistSession: false } });

  // Aynı olay ikinci kez gelirse atla (Polar başarısız teslimleri tekrar dener)
  const { error: dupErr } = await db.from('webhook_events').insert({ id: req.headers.get('webhook-id'), type: event.type });
  if (dupErr && dupErr.code === '23505') return new Response('Zaten işlendi', { status: 202 });

  const plan = planEvent(event);
  if (!plan.userId) {
    console.warn('Kullanıcı bulunamadı', event.type);
    return new Response('Kullanıcı eşleşmedi', { status: 202 });
  }
  if (plan.subscription) {
    const { error } = await db.from('subscriptions').upsert(plan.subscription, { onConflict: 'user_id' });
    if (error) console.error('Abonelik yazılamadı', error);
  }
  if (plan.notification) {
    const { error } = await db.from('notifications').insert({ user_id: plan.userId, ...plan.notification });
    if (error) console.error('Bildirim yazılamadı', error);
  }
  return new Response('ok', { status: 202 });
}

if (typeof Deno !== 'undefined' && Deno.serve) Deno.serve(handler);
