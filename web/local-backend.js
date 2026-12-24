// PC sürümü: mobil sürümdeki backend-core.js ile aynı işlevler, ama yerel sunucuya (server/api.js) bağlanır.
import qrcode from '/vendor/qrcode.mjs';
export { isPremium, priceTrend } from '/src/services/backend-core.js';

async function api(method, path, body) {
  let r;
  try {
    r = await fetch(path, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
  } catch (e) {
    throw new Error('Yerel sunucuya ulaşılamadı. BASLAT.bat penceresi açık mı?');
  }
  const json = await r.json().catch(() => null);
  if (!r.ok) throw new Error((json && json.error) || `Hata (${r.status})`);
  return json;
}

const listeners = new Set();
const emit = () => listeners.forEach(cb => setTimeout(cb, 0));
export function onAuthChange(cb) { listeners.add(cb); return () => listeners.delete(cb); }

export const getAuthState = () => api('GET', '/api/state');
export async function signUp(email, password) { await api('POST', '/api/signup', { email, password }); emit(); return { needsConfirm: false }; }
export async function signIn(email, password) { await api('POST', '/api/login', { email, password }); emit(); }
export async function signOut() { await api('POST', '/api/logout'); emit(); }

export async function enrollTotp() {
  const r = await api('POST', '/api/mfa/enroll');
  const qr = qrcode(0, 'M');
  qr.addData(r.uri);
  qr.make();
  return { ...r, qr: qr.createDataURL(6, 2) };
}
export async function verifyTotp(factorId, code) { await api('POST', '/api/mfa/verify', { code }); emit(); }
export const verifyLogin = code => verifyTotp('totp', code);

export const getSubscription = () => api('GET', '/api/subscription');
export async function startCheckout() { return (await api('POST', '/api/checkout')).url; }
export const refreshCheckout = () => api('POST', '/api/checkout/refresh');

// Ödeme onayı ve bildirimler sunucudan anında gelir (Server-Sent Events)
export function subscribeUser(userId, { onSubscription, onNotification }) {
  const es = new EventSource('/api/events');
  es.addEventListener('subscription', e => onSubscription && onSubscription(JSON.parse(e.data)));
  es.addEventListener('notification', e => onNotification && onNotification(JSON.parse(e.data)));
  return () => es.close();
}

export const listNotifications = () => api('GET', '/api/notifications');
export const markAllRead = () => api('POST', '/api/notifications/read');
export const listFavorites = () => api('GET', '/api/favorites');
export const addFavorite = p => api('POST', '/api/favorites', { item: { key: p.key, title: p.title, price: p.price, url: p.url, image: p.image, source: p.source, brand: p.brand } });
export const removeFavorite = key => api('POST', '/api/favorites/remove', { key });
export function recordPrices(list) {
  const seen = new Set();
  const rows = list.filter(p => p.source !== 'Örnek' && p.key && !seen.has(p.key) && seen.add(p.key)).slice(0, 80)
    .map(p => ({ product_key: p.key, price: Math.round(p.price), title: p.title, source: p.source, url: p.url }));
  return rows.length ? api('POST', '/api/prices', { rows }) : Promise.resolve();
}
export const getPriceHistory = keys => api('POST', '/api/prices/history', { keys: keys.slice(0, 40) });
export const sendFeedback = (p, correct) => api('POST', '/api/feedback', {
  title: p.title, correct, parsed: { cpu: p.cpu.name, gpu: p.gpu.name, ram: p.ram, ssd: p.ssd, type: p.type },
});
export const feedbackStats = () => api('GET', '/api/feedback/stats');
export const getSettings = () => api('GET', '/api/settings');
export const saveSettings = (polarToken, productId) => api('POST', '/api/settings', { polarToken, productId });
