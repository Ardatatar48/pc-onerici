// PC sürümünün yerel API'si: hesap, 2FA, abonelik (Polar), bildirim (SSE), favori, fiyat geçmişi, geri bildirim.
import { hashPassword, checkPassword, newToken, newTotpSecret, verifyTotp, otpauthUri } from './security.js';
import { PolarError } from './polar.js';

const DAY = 864e5;
const SESSION_MS = 30 * DAY;
const FREE_FAVORITES = 3;

class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }
const today = now => new Date(now).toISOString().slice(0, 10);
const httpsOrEmpty = u => (typeof u === 'string' && /^https:\/\//.test(u) ? u.slice(0, 600) : '');
const str = (v, n) => String(v ?? '').slice(0, n);

export function createApi({ store, polar, now = () => Date.now() }) {
  const { data, save, nextId } = store;
  const sse = new Map(); // userId → Set(res)
  const fails = new Map(); // anahtar → { n, until }

  // ---------- yardımcılar ----------
  function limit(key) {
    const f = fails.get(key);
    if (f && f.until > now()) throw new HttpError(429, 'Çok fazla hatalı deneme. 1 dakika bekleyip tekrar dene.');
  }
  function failed(key) {
    const f = fails.get(key) || { n: 0, until: 0 };
    f.n++;
    if (f.n >= 5) { f.until = now() + 60000; f.n = 0; }
    fails.set(key, f);
  }
  function getCookie(req, name) {
    const m = (req.headers.cookie || '').match(new RegExp('(?:^|;\\s*)' + name + '=([^;]+)'));
    return m ? m[1] : null;
  }
  function session(req) {
    const token = getCookie(req, 'sid');
    const s = token && data.sessions[token];
    if (!s) return null;
    if (now() - s.createdAt > SESSION_MS || !data.users[s.userId]) { delete data.sessions[token]; save(); return null; }
    return { token, s, user: data.users[s.userId] };
  }
  const stageOf = sess => (!sess ? 'signedOut' : !(sess.user.totp && sess.user.totp.verified) ? 'needsEnroll' : sess.s.aal !== 'aal2' ? 'needsVerify' : 'ready');
  function ready(req) {
    const sess = session(req);
    if (stageOf(sess) !== 'ready') throw new HttpError(401, 'Giriş yapman ve 2FA kodunu girmen gerekiyor.');
    return sess;
  }
  const pubUser = u => ({ id: u.id, email: u.email });
  const subOf = userId => data.subscriptions[userId] || null;
  const isPremium = sub => !!sub && (sub.status === 'active' || sub.status === 'trialing' ||
    (sub.status === 'canceled' && sub.current_period_end && Date.parse(sub.current_period_end) > now()));
  function setSessionCookie(res, token) {
    res.setHeader('Set-Cookie', `sid=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_MS / 1000}`);
  }
  function startSession(res, userId) {
    const token = newToken();
    data.sessions[token] = { userId, aal: 'aal1', createdAt: now() };
    save();
    setSessionCookie(res, token);
  }

  // ---------- anlık bildirim (Server-Sent Events) ----------
  function push(userId, event, payload) {
    for (const res of sse.get(userId) || []) res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
  }
  function notify(userId, n) {
    const row = { id: nextId(), user_id: userId, read: false, created_at: new Date(now()).toISOString(), ...n };
    data.notifications.push(row);
    save();
    push(userId, 'notification', row);
    return row;
  }
  function setSub(userId, sub) {
    data.subscriptions[userId] = { ...sub, user_id: userId, updated_at: new Date(now()).toISOString() };
    save();
    push(userId, 'subscription', data.subscriptions[userId]);
  }

  // ---------- Polar ödeme onayı (sorgulama) ----------
  async function pollCheckouts() {
    const token = data.settings.polarToken;
    if (!token) return;
    for (const [id, c] of Object.entries(data.checkouts)) {
      if (now() - c.createdAt > 2 * 3600e3) { delete data.checkouts[id]; save(); continue; }
      let co;
      try { co = await polar.getCheckout(token, id); } catch { continue; }
      if (!co || !data.checkouts[id]) continue;
      if (co.status === 'succeeded') {
        delete data.checkouts[id];
        let end = new Date(now() + 30 * DAY).toISOString();
        if (co.subscription_id) {
          try { const s = await polar.getSubscription(token, co.subscription_id); if (s && s.current_period_end) end = s.current_period_end; } catch { /* varsayılan 30 gün */ }
        }
        setSub(c.userId, { status: 'active', polar_subscription_id: co.subscription_id || null, product_id: co.product_id || null, current_period_end: end, cancel_at_period_end: false });
        notify(c.userId, {
          kind: 'payment', title: 'Ödeme alındı ✓',
          body: `${(Number(co.total_amount || 0) / 100).toFixed(2)} ${String(co.currency || 'usd').toUpperCase()} ödemen Polar tarafından onaylandı. Premium üyeliğin aktif!`,
        });
      } else if (co.status === 'failed' || co.status === 'expired') {
        delete data.checkouts[id];
        save();
        notify(c.userId, { kind: 'warn', title: co.status === 'failed' ? 'Ödeme başarısız' : 'Ödeme sayfasının süresi doldu', body: 'Premium etkinleşmedi. İstersen tekrar deneyebilirsin.' });
      }
    }
  }
  let polling = false;
  async function poll() {
    if (polling) return;
    polling = true;
    try { await pollCheckouts(); } finally { polling = false; }
  }
  // Aktif aboneliğin Polar'daki durumunu ara sıra tazele (iptal / sona erme)
  async function refreshSub(userId) {
    const sub = subOf(userId), token = data.settings.polarToken;
    if (!sub || !sub.polar_subscription_id || !token || now() - Date.parse(sub.updated_at || 0) < 10 * 60e3) return;
    try {
      const s = await polar.getSubscription(token, sub.polar_subscription_id);
      if (s && s.status) setSub(userId, { ...sub, status: s.status, current_period_end: s.current_period_end || sub.current_period_end, cancel_at_period_end: !!s.cancel_at_period_end });
    } catch { /* çevrimdışıysa eski durum kalır */ }
  }

  // ---------- uç noktalar ----------
  const routes = {
    'GET /api/state': req => {
      const sess = session(req);
      return { stage: stageOf(sess), user: sess ? pubUser(sess.user) : null, polarConfigured: !!data.settings.polarToken };
    },
    'POST /api/signup': (req, body, res) => {
      const email = str(body.email, 200).trim().toLowerCase();
      const pw = String(body.password || '');
      if (!/^\S+@\S+\.\S+$/.test(email)) throw new HttpError(400, 'Geçerli bir e-posta gir.');
      if (pw.length < 8) throw new HttpError(400, 'Şifre en az 8 karakter olmalı.');
      if (Object.values(data.users).some(u => u.email === email)) throw new HttpError(409, 'Bu e-posta zaten kayıtlı. Giriş yapmayı dene.');
      const id = 'u' + nextId() + '-' + newToken().slice(0, 6);
      data.users[id] = { id, email, pass: hashPassword(pw), totp: null, createdAt: now() };
      startSession(res, id);
      return { ok: true };
    },
    'POST /api/login': (req, body, res) => {
      const email = str(body.email, 200).trim().toLowerCase();
      limit('login:' + email);
      const u = Object.values(data.users).find(x => x.email === email);
      if (!u || !checkPassword(String(body.password || ''), u.pass)) { failed('login:' + email); throw new HttpError(401, 'E-posta veya şifre hatalı.'); }
      startSession(res, u.id);
      return { ok: true };
    },
    'POST /api/logout': (req, body, res) => {
      const sess = session(req);
      if (sess) { delete data.sessions[sess.token]; save(); }
      res.setHeader('Set-Cookie', 'sid=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');
      return { ok: true };
    },
    'POST /api/mfa/enroll': req => {
      const sess = session(req);
      if (!sess) throw new HttpError(401, 'Önce giriş yap.');
      if (sess.user.totp && sess.user.totp.verified) throw new HttpError(409, '2FA zaten kurulu.');
      const secret = newTotpSecret();
      sess.s.pendingSecret = secret;
      save();
      return { factorId: 'totp', secret, uri: otpauthUri(secret, sess.user.email) };
    },
    'POST /api/mfa/verify': req => {
      const sess = session(req);
      if (!sess) throw new HttpError(401, 'Önce giriş yap.');
      const code = str(req.body.code, 6);
      limit('totp:' + sess.user.id);
      const u = sess.user;
      const enrolling = !(u.totp && u.totp.verified);
      const secret = enrolling ? sess.s.pendingSecret : u.totp.secret;
      if (!secret) throw new HttpError(400, '2FA kurulumu başlatılmamış. Sayfayı yenile.');
      const step = /^\d{6}$/.test(code) ? verifyTotp(secret, code, enrolling ? -1 : u.totp.lastStep, now()) : null;
      if (step == null) { failed('totp:' + u.id); throw new HttpError(401, 'Kod hatalı ya da süresi geçti. Uygulamadaki güncel 6 haneli kodu gir.'); }
      u.totp = { secret, verified: true, lastStep: step };
      delete sess.s.pendingSecret;
      sess.s.aal = 'aal2';
      save();
      return { ok: true };
    },
    'GET /api/subscription': req => { const { user } = ready(req); refreshSub(user.id); return subOf(user.id); },
    'GET /api/notifications': req => {
      const { user } = ready(req);
      return data.notifications.filter(n => n.user_id === user.id).sort((a, b) => b.id - a.id).slice(0, 30);
    },
    'POST /api/notifications/read': req => {
      const { user } = ready(req);
      data.notifications.forEach(n => { if (n.user_id === user.id) n.read = true; });
      save();
      return { ok: true };
    },
    'GET /api/favorites': req => {
      const { user } = ready(req);
      return data.favorites.filter(f => f.user_id === user.id).sort((a, b) => b.created_at.localeCompare(a.created_at));
    },
    'POST /api/favorites': req => {
      const { user } = ready(req);
      const it = req.body.item || {};
      const key = str(it.key, 80);
      if (!key) throw new HttpError(400, 'Ürün anahtarı yok.');
      const mine = data.favorites.filter(f => f.user_id === user.id);
      if (mine.some(f => f.product_key === key)) return { ok: true };
      if (!isPremium(subOf(user.id)) && mine.length >= FREE_FAVORITES) throw new HttpError(403, `Ücretsiz planda en fazla ${FREE_FAVORITES} favori. Premium'da sınırsız.`);
      const item = { key, title: str(it.title, 300), price: Number(it.price) || 0, url: httpsOrEmpty(it.url), image: httpsOrEmpty(it.image), source: str(it.source, 30), brand: str(it.brand, 40) };
      data.favorites.push({ user_id: user.id, product_key: key, item, created_at: new Date(now()).toISOString() });
      save();
      return { ok: true };
    },
    'POST /api/favorites/remove': req => {
      const { user } = ready(req);
      const key = str(req.body.key, 80);
      data.favorites = data.favorites.filter(f => !(f.user_id === user.id && f.product_key === key));
      save();
      return { ok: true };
    },
    'POST /api/prices': req => {
      ready(req);
      const day = today(now());
      for (const r of (req.body.rows || []).slice(0, 100)) {
        const key = str(r.product_key, 80), price = Math.round(Number(r.price));
        if (!key || !(price > 0)) continue;
        const h = (data.prices[key] = data.prices[key] || {});
        if (!(day in h)) h[day] = price;
      }
      save();
      return { ok: true };
    },
    'POST /api/prices/history': req => {
      const { user } = ready(req);
      if (!isPremium(subOf(user.id))) return {};
      const since = today(now() - 30 * DAY);
      const out = {};
      for (const key of (req.body.keys || []).slice(0, 60)) {
        const h = data.prices[str(key, 80)];
        if (h) out[key] = Object.entries(h).filter(([d]) => d >= since).sort().map(([day, price]) => ({ day, price }));
      }
      return out;
    },
    'POST /api/feedback': req => {
      const { user } = ready(req);
      const p = req.body.parsed || {};
      data.feedback.push({ user_id: user.id, title: str(req.body.title, 300), correct: !!req.body.correct, created_at: new Date(now()).toISOString(),
        parsed: { cpu: str(p.cpu, 80), gpu: str(p.gpu, 80), ram: Number(p.ram) || null, ssd: Number(p.ssd) || null, type: str(p.type, 10) } });
      save();
      return { ok: true };
    },
    'GET /api/feedback/stats': req => {
      const { user } = ready(req);
      const mine = data.feedback.filter(f => f.user_id === user.id);
      return { n: mine.length, ok: mine.filter(f => f.correct).length };
    },
    'GET /api/settings': () => {
      const t = data.settings.polarToken || '';
      return { polarConfigured: !!t, tokenHint: t ? t.slice(0, 10) + '…' + t.slice(-4) : '', productId: data.settings.polarProductId || '' };
    },
    'POST /api/settings': async req => {
      const token = str(req.body.polarToken, 300).trim();
      const productId = str(req.body.productId, 100).trim();
      if (!token) { delete data.settings.polarToken; delete data.settings.polarProductId; save(); return routes['GET /api/settings'](); }
      await polar.check(token);
      data.settings.polarToken = token;
      data.settings.polarProductId = productId || data.settings.polarProductId || '';
      if (!data.settings.polarProductId) data.settings.polarProductId = (await polar.createProduct(token)).id;
      save();
      return routes['GET /api/settings']();
    },
    'POST /api/checkout': async req => {
      const { user } = ready(req);
      if (isPremium(subOf(user.id))) throw new HttpError(409, 'Zaten Premium üyesin.');
      const token = data.settings.polarToken;
      if (!token) throw new HttpError(400, 'Polar bağlı değil. Sağ üstteki ⚙️ Ayarlar\'dan Polar anahtarını gir.');
      if (!data.settings.polarProductId) { data.settings.polarProductId = (await polar.createProduct(token)).id; save(); }
      const co = await polar.createCheckout(token, { productId: data.settings.polarProductId, user: pubUser(user) });
      if (!co || !co.url) throw new HttpError(502, 'Polar ödeme sayfası oluşturamadı.');
      data.checkouts[co.id] = { userId: user.id, createdAt: now() };
      save();
      return { url: co.url, id: co.id };
    },
    'POST /api/checkout/refresh': async req => { const { user } = ready(req); await poll(); return subOf(user.id); },
  };

  // SSE bağlantısı: GET /api/events
  function events(req, res) {
    let sess;
    try { sess = ready(req); } catch (e) { res.writeHead(401); return res.end(); }
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
    res.write(': bağlandı\n\n');
    const set = sse.get(sess.user.id) || new Set();
    set.add(res);
    sse.set(sess.user.id, set);
    const ka = setInterval(() => res.write(': ping\n\n'), 25000);
    req.on('close', () => { clearInterval(ka); set.delete(res); });
  }

  async function handle(req, res, body) {
    const key = `${req.method} ${new URL(req.url, 'http://x').pathname}`;
    if (key === 'GET /api/events') return events(req, res);
    const fn = routes[key];
    const send = (status, obj) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };
    if (!fn) return send(404, { error: 'Bulunamadı' });
    try {
      req.body = body || {};
      const out = await fn(req, req.body, res);
      send(200, out === undefined ? null : out);
    } catch (e) {
      if (e instanceof HttpError) return send(e.status, { error: e.message });
      if (e instanceof PolarError) return send(502, { error: e.message });
      console.error(e);
      send(500, { error: 'Sunucu hatası: ' + e.message });
    }
  }

  const timer = setInterval(() => { if (Object.keys(data.checkouts).length) poll(); }, 3000);
  timer.unref && timer.unref();
  return { handle, poll, stop: () => clearInterval(timer) };
}
