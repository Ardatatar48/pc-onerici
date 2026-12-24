// ===== AYARLAR =====
// Supabase Dashboard → Project Settings → API (ya da "Connect") ekranından kopyala.
// Publishable key (sb_publishable_…) ya da eski "anon" key olabilir. Bu anahtar uygulamada durabilir;
// gizli (secret / service_role) anahtarı ASLA buraya yazma.
export const SUPABASE_URL = 'https://PROJE-ID.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_BURAYA';

// Ücretsiz ve Premium planın farkları
export const PLAN = {
  free: { pages: 1, sources: ['trendyol'], favorites: 3, priceHistory: false, fps: false, label: 'Ücretsiz' },
  premium: { pages: 3, sources: ['trendyol', 'hepsiburada'], favorites: 999, priceHistory: true, fps: true, label: 'Premium' },
};
export const PREMIUM_PRICE_TEXT = 'aylık 4,99 $ (test ödemesi)';
