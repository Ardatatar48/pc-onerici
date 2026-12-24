// Basit JSON veri deposu (kullanıcılar, oturumlar, abonelikler, bildirimler, favoriler, fiyat geçmişi).
// Varsayılan konum: <kullanıcı klasörü>/.pc-onerici/veri.json  (PCO_DATA ile değiştirilebilir)
import { readFileSync, writeFileSync, renameSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { homedir } from 'node:os';

const EMPTY = () => ({
  users: {},          // id → { id, email, pass, totp: { secret, verified, lastStep }, createdAt }
  sessions: {},       // token → { userId, aal, createdAt, pendingSecret }
  subscriptions: {},  // userId → { status, polar_subscription_id, product_id, current_period_end, cancel_at_period_end, updated_at }
  notifications: [],  // { id, user_id, kind, title, body, read, created_at }
  favorites: [],      // { user_id, product_key, item, created_at }
  prices: {},         // product_key → { 'YYYY-MM-DD': price }
  feedback: [],       // { user_id, title, parsed, correct, created_at }
  checkouts: {},      // checkoutId → { userId, createdAt, url }
  settings: {},       // { polarToken, polarProductId }
  seq: 1,
});

export function openStore(file = process.env.PCO_DATA || join(homedir(), '.pc-onerici', 'veri.json')) {
  let data = EMPTY();
  if (existsSync(file)) {
    try { data = { ...EMPTY(), ...JSON.parse(readFileSync(file, 'utf8')) }; } catch (e) { console.error('Veri dosyası okunamadı, yeni dosya açılıyor:', e.message); }
  }
  let timer = null;
  const save = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      mkdirSync(dirname(file), { recursive: true });
      const tmp = file + '.tmp';
      writeFileSync(tmp, JSON.stringify(data));
      renameSync(tmp, file); // yarım yazılmış dosya kalmasın
    }, 50);
  };
  const nextId = () => data.seq++;
  return { data, save, nextId, file };
}
