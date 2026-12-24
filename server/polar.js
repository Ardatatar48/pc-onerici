// Polar (sandbox) bağlantısı: ürün oluşturma, ödeme sayfası (checkout) açma ve ödemenin onayını sorgulama.
// Polar bilgisayarına webhook gönderemez (localhost dışarıdan erişilemez); bu yüzden sunucu,
// açık ödemeleri birkaç saniyede bir Polar API'sine sorar ve "succeeded" olunca Premium'u açar.
const API = process.env.POLAR_API_URL || 'https://sandbox-api.polar.sh';
const HEADERS = token => ({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'Polar-Version': '2026-10' });

export class PolarError extends Error {}
function explain(status, body) {
  if (status === 401) return 'Polar anahtarı geçersiz. sandbox.polar.sh → Settings → Developers bölümünden yeni token oluşturup tekrar yapıştır.';
  if (status === 403) return 'Polar anahtarının yetkisi yetmiyor. Token oluştururken tüm yetkileri (scopes) işaretle.';
  if (status === 404) return 'Polar ürünü bulunamadı. Ayarlar\'da ürün ID\'sini boş bırakırsan uygulama kendisi oluşturur.';
  const d = body && (body.detail || body.error);
  return `Polar hatası (${status})${d ? ': ' + (typeof d === 'string' ? d : JSON.stringify(d).slice(0, 200)) : ''}`;
}
async function call(token, method, path, body, fetchImpl = fetch) {
  let r;
  try {
    r = await fetchImpl(API + path, { method, headers: HEADERS(token), body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20000) });
  } catch (e) {
    throw new PolarError('Polar\'a bağlanılamadı. İnternet bağlantını kontrol et.');
  }
  const json = await r.json().catch(() => ({}));
  if (!r.ok) throw new PolarError(explain(r.status, json));
  return json;
}

export function makePolar(fetchImpl = fetch) {
  return {
    // Anahtarı doğrular (ürün listesini okuyabiliyor mu?)
    check: token => call(token, 'GET', '/v1/products/?limit=1', null, fetchImpl),
    createProduct: token => call(token, 'POST', '/v1/products/', {
      name: 'PC Önerici Premium',
      description: 'Hepsiburada taraması, 3 kat ilan, tahmini oyun FPS\'i, fiyat geçmişi, sınırsız favori.',
      recurring_interval: 'month',
      recurring_interval_count: 1,
      prices: [{ amount_type: 'fixed', price_amount: 499, price_currency: 'usd' }],
    }, fetchImpl),
    createCheckout: (token, { productId, user }) => call(token, 'POST', '/v1/checkouts/', {
      products: [productId],
      external_customer_id: user.id,
      customer_email: user.email,
      metadata: { user_id: user.id, app: 'pc-onerici' },
    }, fetchImpl),
    getCheckout: (token, id) => call(token, 'GET', `/v1/checkouts/${encodeURIComponent(id)}`, null, fetchImpl),
    getSubscription: (token, id) => call(token, 'GET', `/v1/subscriptions/${encodeURIComponent(id)}`, null, fetchImpl),
  };
}

// ---- Test için sahte Polar (PCO_FAKE_POLAR=1): ödeme sayfası yerel /sahte-polar/… adresinde açılır ----
export function makeFakePolar(baseUrl) {
  const checkouts = {};
  let n = 0;
  return {
    checkouts,
    check: async token => { if (token !== 'polar_oat_test') throw new PolarError(explain(401)); return { items: [] }; },
    createProduct: async () => ({ id: 'prod_test' }),
    createCheckout: async (token, { productId, user }) => {
      const id = 'co_' + (++n);
      checkouts[id] = { id, status: 'open', product_id: productId, external_customer_id: user.id, total_amount: 499, currency: 'usd', subscription_id: null };
      return { id, url: `${baseUrl()}/sahte-polar/${id}` };
    },
    getCheckout: async (token, id) => checkouts[id],
    getSubscription: async (token, id) => ({ id, status: 'active', current_period_end: new Date(Date.now() + 30 * 864e5).toISOString() }),
    pay: id => { const c = checkouts[id]; if (c) { c.status = 'succeeded'; c.subscription_id = 'sub_' + id; } },
  };
}
