// Supabase işlemleri (platformdan bağımsız): giriş, 2FA, abonelik, bildirim, favori, fiyat geçmişi, geri bildirim.
// İstemci, platforma özel dosyada (mobil: backend.js, PC: web/app.js) oluşturulup initBackend ile verilir.
export let supabase = null;
export function initBackend(client) { supabase = client; }
export function onAuthChange(cb) {
  const { data } = supabase.auth.onAuthStateChange(() => setTimeout(cb, 0));
  return () => data.subscription.unsubscribe();
}

const TR_ERRORS = [
  [/invalid login credentials/i, 'E-posta veya şifre hatalı.'],
  [/already registered|already been registered/i, 'Bu e-posta zaten kayıtlı. Giriş yapmayı dene.'],
  [/email not confirmed/i, 'Önce e-postandaki doğrulama bağlantısına tıklamalısın.'],
  [/password should be at least|weak password/i, 'Şifre en az 6 karakter olmalı.'],
  [/invalid totp|invalid mfa|code.*(invalid|expired)|challenge.*expired/i, 'Kod hatalı ya da süresi geçti. Uygulamadaki güncel 6 haneli kodu gir.'],
  [/rate limit|too many/i, 'Çok fazla deneme yapıldı. Biraz bekleyip tekrar dene.'],
  [/network request failed|failed to fetch/i, 'İnternet bağlantısı yok ya da sunucuya ulaşılamadı.'],
  [/unable to validate email|invalid email/i, 'Geçerli bir e-posta adresi gir.'],
];
export function trError(msg) {
  for (const [re, tr] of TR_ERRORS) if (re.test(msg || '')) return tr;
  return msg || 'Bilinmeyen hata';
}
const must = ({ data, error }) => {
  if (error) throw new Error(trError(error.message));
  return data;
};

// ---------- Giriş / kayıt ----------
export async function signUp(email, password) {
  const data = must(await supabase.auth.signUp({ email: email.trim(), password }));
  return { needsConfirm: !data.session };
}
export async function signIn(email, password) {
  must(await supabase.auth.signInWithPassword({ email: email.trim(), password }));
}
export async function signOut() {
  await supabase.auth.signOut();
}

// Uygulamanın hangi ekranı göstereceğini belirler
export async function getAuthState() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return { stage: 'signedOut', user: null };
  const factors = must(await supabase.auth.mfa.listFactors());
  const verified = (factors.totp || []).filter(f => f.status === 'verified');
  if (!verified.length) return { stage: 'needsEnroll', user: session.user };
  const aal = must(await supabase.auth.mfa.getAuthenticatorAssuranceLevel());
  if (aal.currentLevel !== 'aal2') return { stage: 'needsVerify', user: session.user };
  return { stage: 'ready', user: session.user };
}

// ---------- 2FA (TOTP: Google / Microsoft Authenticator) ----------
export async function enrollTotp() {
  const factors = must(await supabase.auth.mfa.listFactors());
  for (const f of factors.all || []) {
    if (f.status === 'unverified') await supabase.auth.mfa.unenroll({ factorId: f.id });
  }
  const data = must(await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'PC Önerici ' + Date.now(), issuer: 'PC Önerici' }));
  return { factorId: data.id, secret: data.totp.secret, uri: data.totp.uri, qr: data.totp.qr_code };
}
export async function verifyTotp(factorId, code) {
  must(await supabase.auth.mfa.challengeAndVerify({ factorId, code: code.trim() }));
}
export async function verifyLogin(code) {
  const factors = must(await supabase.auth.mfa.listFactors());
  const f = (factors.totp || []).find(x => x.status === 'verified');
  if (!f) throw new Error('Kayıtlı doğrulayıcı bulunamadı.');
  await verifyTotp(f.id, code);
}

// ---------- Abonelik (Polar) ----------
export async function getSubscription(userId) {
  return must(await supabase.from('subscriptions').select('*').eq('user_id', userId).maybeSingle());
}
export function isPremium(sub, now = new Date()) {
  if (!sub) return false;
  if (sub.status === 'active' || sub.status === 'trialing') return true;
  return sub.status === 'canceled' && !!sub.current_period_end && new Date(sub.current_period_end) > now;
}
export async function startCheckout() {
  const { data, error } = await supabase.functions.invoke('create-checkout', { body: {} });
  if (error) {
    let msg = error.message;
    try { const j = await error.context.json(); msg = j.error || msg; } catch (e) { /* gövde yok */ }
    throw new Error(trError(msg));
  }
  if (!data || !data.url) throw new Error('Ödeme sayfası adresi alınamadı.');
  return data.url;
}

// Abonelik ve bildirim değişikliklerini anında dinler
export function subscribeUser(userId, { onSubscription, onNotification }) {
  const ch = supabase
    .channel('kullanici-' + userId)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'subscriptions', filter: `user_id=eq.${userId}` },
      payload => onSubscription && onSubscription(payload.new))
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
      payload => onNotification && onNotification(payload.new))
    .subscribe();
  return () => supabase.removeChannel(ch);
}

// ---------- Bildirimler ----------
export async function listNotifications() {
  return must(await supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(30));
}
export async function markAllRead(userId) {
  await supabase.from('notifications').update({ read: true }).eq('user_id', userId).eq('read', false);
}

// ---------- Favoriler ----------
const slim = p => ({ title: p.title, price: p.price, url: p.url || '', image: p.image || '', source: p.source, key: p.key, brand: p.brand });
export async function listFavorites() {
  return must(await supabase.from('favorites').select('product_key, item, created_at').order('created_at', { ascending: false }));
}
export async function addFavorite(p) {
  must(await supabase.from('favorites').insert({ product_key: p.key, item: slim(p) }));
}
export async function removeFavorite(key) {
  must(await supabase.from('favorites').delete().eq('product_key', key));
}

// ---------- Fiyat geçmişi ----------
export async function recordPrices(list) {
  const seen = new Set();
  const rows = list.filter(p => p.source !== 'Örnek' && p.key && !seen.has(p.key) && seen.add(p.key)).slice(0, 80)
    .map(p => ({ product_key: p.key, price: Math.round(p.price), title: p.title.slice(0, 200), source: p.source, url: p.url || null }));
  if (!rows.length) return;
  await supabase.from('price_history').upsert(rows, { onConflict: 'product_key,seen_on', ignoreDuplicates: true });
}
export async function getPriceHistory(keys) {
  if (!keys.length) return {};
  const since = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
  const rows = must(await supabase.from('price_history').select('product_key, seen_on, price')
    .in('product_key', keys.slice(0, 40)).gte('seen_on', since).order('seen_on'));
  const map = {};
  for (const r of rows) (map[r.product_key] = map[r.product_key] || []).push({ day: r.seen_on, price: +r.price });
  return map;
}
// Geçmişe göre fiyat eğilimi
export function priceTrend(points, current) {
  if (!points || !points.length) return null;
  const first = points[0];
  const today = new Date().toISOString().slice(0, 10);
  const older = points.filter(x => x.day < today);
  if (!older.length) return { firstSeen: true };
  const min = Math.min(...points.map(x => x.price), current);
  const days = Math.max(1, Math.round((Date.parse(today) - Date.parse(first.day)) / 864e5));
  return { days, diff: current - first.price, min, isLowest: current <= min };
}

// ---------- Doğruluk geri bildirimi ----------
export async function sendFeedback(p, correct) {
  must(await supabase.from('parse_feedback').insert({
    title: p.title, correct,
    parsed: { cpu: p.cpu.name, gpu: p.gpu.name, ram: p.ram, ssd: p.ssd, type: p.type },
  }));
}
export async function feedbackStats() {
  const rows = must(await supabase.from('parse_feedback').select('correct'));
  return { n: rows.length, ok: rows.filter(r => r.correct).length };
}
