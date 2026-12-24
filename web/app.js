// PC Önerici — PC (tarayıcı) arayüzü. Motor mobil sürümle ortak (src/); hesap/2FA/Polar yerel sunucuda (server/).
import { SORTS, PURPOSES, compareTwo, whyText, bottlenecks, fpsEstimate, fmtTL, fmtGb } from '/src/engine/score.js';
import { parseQuery } from '/src/engine/nlsearch.js';
import { setFetcher } from '/src/services/scraper.js';
import { runSearch } from '/src/services/search.js';
import { PLAN, PREMIUM_PRICE_TEXT } from '/src/config.js';
import {
  onAuthChange, getAuthState, signIn, signUp, signOut, enrollTotp, verifyTotp, verifyLogin,
  getSubscription, isPremium, startCheckout, refreshCheckout, subscribeUser, listNotifications, markAllRead, listFavorites,
  addFavorite, removeFavorite, recordPrices, getPriceHistory, priceTrend, sendFeedback, feedbackStats, getSettings, saveSettings,
} from '/local-backend.js';

// ---------- yardımcılar ----------
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeUrl = u => (/^https:\/\//.test(u || '') ? u : '');
const app = document.getElementById('app');

// Mağaza istekleri yerel sunucu üzerinden (tarayıcı CORS engeline takılmaz)
setFetcher(async url => {
  const r = await fetch('/api/fetch?url=' + encodeURIComponent(url));
  return r.json();
});


const DEFAULT_FILTERS = { min: '', max: '', type: 'hepsi', purpose: 'genel', minRam: 0, minSsd: 0, brands: [], screen: 'hepsi', noRefurb: true, hepsiburada: true, minGpu: null };
const BRAND_OPTS = ['Lenovo', 'Asus', 'MSI', 'HP', 'Dell', 'Acer', 'Apple', 'Monster', 'Casper', 'Huawei'];

const S = {
  stage: 'loading', polar: { polarConfigured: false }, settingsBusy: false, settingsErr: null, user: null, sub: null, notifs: [], favs: [], stats: null,
  tab: 'search', f: { ...DEFAULT_FILTERS }, q: '', chips: [], res: null, busy: false, live: {}, history: null,
  feedbackDone: {}, checkoutBusy: false, sort: 'puan', sel: [], showAll: false, checkMode: false,
  authMode: 'login', authMsg: null, authBusy: false, enroll: null, mfaErr: null, mfaBusy: false, settings: false,
};
const premium = () => S.stage === 'ready' && isPremium(S.sub);
const plan = () => (premium() ? PLAN.premium : PLAN.free);
const signedIn = () => S.stage === 'ready';
const unread = () => S.notifs.filter(n => !n.read).length;
const set = patch => { Object.assign(S, patch); render(); };

// ---------- bildirim ----------
function toast(t) {
  const box = document.getElementById('toast');
  const el = document.createElement('div');
  el.className = 'toast ' + (t.kind || 'info');
  el.innerHTML = `<b>${t.kind === 'payment' ? '💳 ' : '🔔 '}${esc(t.title)}</b>${t.body ? `<div>${esc(t.body)}</div>` : ''}`;
  el.onclick = () => el.remove();
  box.prepend(el);
  setTimeout(() => el.remove(), 7000);
  if (t.kind === 'payment' && 'Notification' in window && Notification.permission === 'granted') {
    try { new Notification(t.title, { body: t.body || '' }); } catch { /* yok say */ }
  }
}

// ---------- oturum ----------
async function refreshAuth() {
  try {
    const s = await getAuthState();
    const stage = S.stage === 'guest' && s.stage === 'signedOut' ? 'guest' : s.stage;
    const changedUser = (S.user && S.user.id) !== (s.user && s.user.id) || S.stage !== stage;
    S.user = s.user;
    S.polar.polarConfigured = s.polarConfigured;
    if (stage === 'needsEnroll' && S.stage !== 'needsEnroll') { S.stage = stage; render(); startEnroll(); return; }
    S.stage = stage;
    if (changedUser && stage === 'ready') startUserSession();
    render();
  } catch (e) { set({ stage: 'signedOut' }); toast({ kind: 'error', title: 'Sunucuya bağlanılamadı', body: e.message }); }
}
let stopRealtime = null;
async function loadUserData() {
  if (!S.user) return;
  const [sub, notifs, favs, stats] = await Promise.all([
    getSubscription(S.user.id).catch(() => null), listNotifications().catch(() => []),
    listFavorites().catch(() => []), feedbackStats().catch(() => null),
  ]);
  set({ sub, notifs, favs, stats });
}
function startUserSession() {
  if (stopRealtime) stopRealtime();
  loadUserData();
  stopRealtime = subscribeUser(S.user.id, {
    onSubscription: row => row && set({ sub: row }),
    onNotification: row => { if (!row) return; S.notifs = [row, ...S.notifs.filter(x => x.id !== row.id)]; toast(row); render(); },
  });
}
// Ödeme sekmesinden geri dönünce durumu tazele
document.addEventListener('visibilitychange', () => { if (!document.hidden && signedIn()) refreshCheckout().catch(() => {}).then(loadUserData); });

async function startEnroll() {
  set({ enroll: null, mfaErr: null });
  try { set({ enroll: await enrollTotp() }); } catch (e) { set({ mfaErr: e.message }); }
}

// ---------- arama ----------
async function doSearch(f, useDemo) {
  set({ busy: true, live: {}, history: null, feedbackDone: {}, sel: [], showAll: false, checkMode: false });
  const res = await runSearch(f, { plan: plan(), useDemo, onStatus: live => set({ live }) });
  set({ res, tab: 'results', busy: false });
  if (signedIn() && !res.demo) {
    recordPrices(res.list).catch(() => {});
    if (premium()) getPriceHistory(res.list.slice(0, 40).map(p => p.key)).then(history => set({ history })).catch(() => {});
  }
}
function understand() {
  const { filters, chips } = parseQuery(S.q);
  const f = { ...DEFAULT_FILTERS, hepsiburada: S.f.hepsiburada };
  if (filters.min) f.min = String(filters.min);
  if (filters.max) f.max = String(filters.max);
  for (const k of ['type', 'purpose', 'minRam', 'minSsd', 'brands', 'screen', 'minGpu']) if (filters[k] != null) f[k] = filters[k];
  if (filters.noRefurb === false) f.noRefurb = false;
  S.f = f; S.chips = chips.length ? chips : ['Anlayamadım, filtreleri elle seçebilirsin'];
  return f;
}

// ---------- premium ----------
function goLogin() { set({ stage: 'signedOut', settings: false }); }
async function openSettings() {
  set({ settings: !S.settings, settingsErr: null });
  if (S.settings) { try { set({ polar: await getSettings() }); } catch (e) { /* yok say */ } }
}
async function upgrade() {
  if (!signedIn()) return goLogin();
  if (!S.polar.polarConfigured) {
    toast({ kind: 'warn', title: 'Önce Polar\'ı bağla', body: 'Sağ üstteki ⚙️ Ayarlar\'a Polar anahtarını yapıştır (bir kere yapılır).' });
    return openSettings();
  }
  if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
  const win = window.open('', '_blank'); // açılır pencere engeline takılmamak için hemen aç
  set({ checkoutBusy: true });
  try {
    const url = await startCheckout();
    if (win) win.location = url; else window.open(url, '_blank');
    toast({ kind: 'info', title: 'Ödeme sayfası açıldı', body: 'Test kartı: 4242 4242 4242 4242 · ileri bir tarih · herhangi bir CVC. Ödeme onaylanınca burada bildirim çıkacak.' });
  } catch (e) {
    if (win) win.close();
    toast({ kind: 'error', title: 'Ödeme başlatılamadı', body: e.message });
  }
  set({ checkoutBusy: false });
}

async function toggleFav(key) {
  const p = (S.res && S.res.list.find(x => x.key === key)) || { key };
  const has = S.favs.some(f => f.product_key === key);
  try {
    if (has) { await removeFavorite(key); return set({ favs: S.favs.filter(f => f.product_key !== key) }); }
    if (S.favs.length >= plan().favorites) return toast({ kind: 'warn', title: 'Favori sınırı', body: `Ücretsiz planda en fazla ${plan().favorites} favori. Premium'da sınırsız.` });
    await addFavorite(p);
    set({ favs: [{ product_key: key, item: p, created_at: new Date().toISOString() }, ...S.favs] });
  } catch (e) { toast({ kind: 'error', title: 'Favori kaydedilemedi', body: e.message }); }
}

// ================= GÖRÜNÜMLER =================
const chip = (label, on, act, data = '') => `<button class="chip${on ? ' on' : ''}" data-act="${act}" ${data}>${esc(label)}</button>`;
const chipRow = (title, key, options) => `
  <label class="lbl">${title}</label>
  <div class="chips">${options.map(([v, l]) => chip(l, S.f[key] === v, 'setf', `data-k="${key}" data-v='${esc(JSON.stringify(v))}'`)).join('')}</div>`;
const thumb = uri => (safeUrl(uri) ? `<img class="thumb" src="${esc(uri)}" alt="" loading="lazy" onerror="this.outerHTML='<div class=&quot;thumb empty&quot;>💻</div>'">` : '<div class="thumb empty">💻</div>');
const specLine = p => `<div class="spec">${esc(p.cpu.name)} [${p.cpu.score}] · ${esc(p.gpu.name)} [${Math.round(p.gpu.raw)}]${p.gpu.tgp ? ` ${p.gpu.tgp}W` : ''}<br>
  ${p.ram || '?'} GB RAM · ${fmtGb(p.ssd)} SSD${p.screen ? ` · ${p.screen}"` : ''}${p.hz ? ` ${p.hz}Hz` : ''} · ${p.type === 'laptop' ? 'Laptop' : 'Masaüstü'}${p.rating ? ` · ★ ${p.rating.toFixed(1)}${p.reviews ? ` (${p.reviews})` : ''}` : ''}</div>`;
const warnList = items => items.map(w => `<div class="warn ${w.level === 'warn' ? 'w' : 'i'}">${w.level === 'warn' ? '⚠️' : 'ℹ️'} ${esc(w.text)}</div>`).join('');
const fpsBlock = p => {
  if (!premium()) return `<button class="lock" data-act="upgrade">🔒 Tahmini oyun FPS'i Premium'da</button>`;
  const col = { good: 'var(--good)', ok: 'var(--warn)', bad: 'var(--bad)' };
  return `<div class="fps">${fpsEstimate(p).map(g => `<div><b style="color:${col[g.level]}">~${g.fps}</b><span>${esc(g.game)}</span></div>`).join('')}</div>`;
};
function trendLine(p) {
  if (!premium() || !S.history) return '';
  const t = priceTrend(S.history[p.key], p.price);
  if (!t) return '';
  if (t.firstSeen) return '<div class="trend dim">📈 Fiyat takibi bugün başladı</div>';
  const txt = Math.abs(t.diff) < 1 ? `Son ${t.days} günde fiyat değişmedi` : t.diff < 0 ? `Son ${t.days} günde ${fmtTL(-t.diff)} düştü` : `Son ${t.days} günde ${fmtTL(t.diff)} arttı`;
  const c = t.diff < 0 ? 'var(--good)' : t.diff > 0 ? 'var(--bad)' : 'var(--dim)';
  return `<div class="trend" style="color:${c}">📈 ${txt}${t.isLowest && t.days > 1 ? ' · en düşük fiyat!' : ''}</div>`;
}
const favBtn = p => (signedIn() ? `<button class="fav" data-act="fav" data-key="${esc(p.key)}" title="Favori">${S.favs.some(f => f.product_key === p.key) ? '❤️' : '🤍'}</button>` : '');
const prodLink = (p, inner) => (safeUrl(p.url) ? `<a class="prod" href="${esc(p.url)}" target="_blank" rel="noopener">${inner}</a>` : `<div class="prod">${inner}</div>`);

const PICK_META = { top: ['🏆', 'En Güçlü', 'var(--blue)'], value: ['💰', 'Fiyat / Performans', 'var(--good)'], balanced: ['⚖️', 'Dengeli Seçim', 'var(--warn)'] };
function pickCard(kind, p, maxPerf) {
  const [icon, title, color] = PICK_META[kind];
  const purpose = S.res.purpose;
  return `<div class="pick" style="border-color:${color}">
    <div class="head"><span class="kind" style="color:${color}">${icon} ${title}</span><span>${favBtn(p)} <span class="score">${Math.round(p.perf / maxPerf * 100)}/100</span></span></div>
    ${prodLink(p, `${thumb(p.image)}<div><div class="pname">${esc(p.title)}</div><div class="price">${fmtTL(p.price)} <small>· ${esc(p.source)}</small></div></div>`)}
    ${trendLine(p)}
    <div class="why">${esc(whyText(kind, p, S.res.rec.top))}</div>
    ${specLine(p)}
    ${warnList(bottlenecks(p, purpose))}
    ${!p.gpu.integrated || purpose === 'oyun' ? fpsBlock(p) : ''}
    ${safeUrl(p.url) ? `<a href="${esc(p.url)}" target="_blank" rel="noopener" style="margin-top:10px;font-weight:700">Ürüne git ›</a>` : ''}
  </div>`;
}
function comparePanel(a, b, title) {
  const c = compareTwo(a, b);
  return `<div class="cmp"><b>${esc(title)}</b><ul>${c.lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul><div class="verdict">${esc(c.verdict)}</div></div>`;
}

function viewHeader() {
  const badge = premium() ? '<span class="badge gold">⭐ PREMIUM</span>' : `<span class="badge">${S.stage === 'guest' ? 'MİSAFİR' : 'ÜCRETSİZ'}</span>`;
  const main = !['signedOut', 'needsEnroll', 'needsVerify', 'loading'].includes(S.stage);
  return `<header class="top">
    <h1>💻 PC Önerici</h1>
    ${main ? `<nav class="tabs">
      <button class="tab${S.tab === 'search' ? ' on' : ''}" data-act="tab" data-v="search">🔍 Ara</button>
      <button class="tab${S.tab === 'results' ? ' on' : ''}" data-act="tab" data-v="results" ${S.res ? '' : 'disabled'}>📋 Sonuçlar</button>
      <button class="tab${S.tab === 'account' ? ' on' : ''}" data-act="tab" data-v="account">👤 Hesap</button></nav>` : '<span></span>'}
    <div class="hright">${main ? badge : ''}
      ${signedIn() ? `<button class="iconbtn" data-act="tab" data-v="account" title="Bildirimler">🔔${unread() ? `<span class="dot">${unread()}</span>` : ''}</button>` : ''}
      <button class="iconbtn" data-act="settings" title="Ayarlar">⚙️</button></div>
  </header>`;
}

function viewSettings() {
  const p = S.polar;
  return `<div class="card narrow">
    <h2>⚙️ Ödeme ayarı (Polar)</h2>
    <p>Durum: ${p.polarConfigured ? `<b style="color:var(--good)">Polar bağlı ✓</b> <span class="dim">(${esc(p.tokenHint)} · ürün ${esc(p.productId)})</span>` : '<b style="color:var(--warn)">bağlı değil</b>'}</p>
    <ol class="dim" style="padding-left:18px">
      <li><a href="https://sandbox.polar.sh/start" target="_blank" rel="noopener">sandbox.polar.sh</a> adresinde ücretsiz hesap aç ve bir organizasyon oluştur (test ortamı, gerçek para yok).</li>
      <li><b>Settings → Developers → New Token</b>: tüm yetkileri (scopes) işaretle, oluştur ve kopyala.</li>
      <li>Aşağıya yapıştır, <b>Kaydet</b>'e bas. "PC Önerici Premium" ürünü (aylık 4,99 $) otomatik oluşturulur.</li>
    </ol>
    <form data-form="settings">
      <label class="lbl">Polar token</label><input class="in" id="polar-token" type="password" autocomplete="off" placeholder="polar_oat_…">
      <details class="dim" style="margin-top:8px"><summary>Gelişmiş: kendi ürün ID'm var</summary>
        <input class="in" id="polar-product" placeholder="Boş bırak: otomatik oluşturulur" value="${esc(p.productId || '')}" style="margin-top:6px"></details>
      <button class="btn" ${S.settingsBusy ? 'disabled' : ''}>${S.settingsBusy ? 'Polar\'a bağlanılıyor…' : 'Kaydet'}</button>
    </form>
    ${S.settingsErr ? `<div class="err">${esc(S.settingsErr)}</div>` : ''}
    ${p.polarConfigured ? '<button class="btn ghost" data-act="clearPolar">Polar bağlantısını kaldır</button>' : ''}
    <button class="btn ghost" data-act="settings">Kapat</button>
    <p class="dim" style="margin-top:12px">Anahtar yalnızca bu bilgisayardaki yerel sunucuda saklanır, tarayıcıya geri gönderilmez.</p>
  </div>`;
}

function viewAuth() {
  const m = S.authMsg;
  return `<div class="card narrow">
    <h2 style="font-size:24px">Hoş geldin 👋</h2>
    <p class="dim">Trendyol ve Hepsiburada'daki bilgisayarları puanlar, bütçene göre en mantıklı 3 tanesini önerir.</p>
    <div class="row" style="margin:14px 0 4px">
      <button class="tab${S.authMode === 'login' ? ' on' : ''}" data-act="authMode" data-v="login">Giriş yap</button>
      <button class="tab${S.authMode === 'signup' ? ' on' : ''}" data-act="authMode" data-v="signup">Kayıt ol</button>
    </div>
    <form data-form="auth">
      <label class="lbl">E-posta</label><input class="in" id="email" type="email" autocomplete="email" required>
      <label class="lbl">Şifre</label><input class="in" id="pw" type="password" minlength="8" required placeholder="en az 8 karakter">
      <button class="btn" ${S.authBusy ? 'disabled' : ''}>${S.authBusy ? 'Bekle…' : S.authMode === 'login' ? 'Giriş yap' : 'Hesap oluştur'}</button>
    </form>
    ${m && m.err ? `<div class="err">${esc(m.err)}</div>` : ''}${m && m.ok ? `<div class="ok">${esc(m.ok)}</div>` : ''}
    <p class="dim" style="margin-top:14px">🔐 Hesabın iki adımlı doğrulama (Google/Microsoft Authenticator) ile korunur.</p>
    <button class="btn ghost" data-act="guest">Giriş yapmadan dene (ücretsiz plan)</button>
  </div>`;
}

function viewEnroll() {
  const e = S.enroll;
  return `<div class="card narrow">
    <h2>🔐 İki adımlı doğrulama kurulumu</h2>
    <p class="dim">Hesabını korumak ve ödeme yapabilmek için gerekli. Telefonundaki Google Authenticator ya da Microsoft Authenticator ile aşağıdaki QR kodu tara.</p>
    ${!e && !S.mfaErr ? '<div class="spinner"></div>' : ''}
    ${e ? `${e.qr ? `<img class="qr" src="${esc(e.qr)}" alt="2FA QR kodu">` : ''}
      <p class="dim">QR taranmıyorsa uygulamada "Kurulum anahtarı gir" seçeneğine bunu yaz:</p>
      <div class="secret">${esc(e.secret.replace(/(.{4})/g, '$1 ').trim())}</div>
      <form data-form="enroll"><label class="lbl">Uygulamadaki 6 haneli kod</label>
      <input class="in code" id="code" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="123456">
      <button class="btn" ${S.mfaBusy ? 'disabled' : ''}>Doğrula ve etkinleştir</button></form>` : ''}
    ${S.mfaErr ? `<div class="err">${esc(S.mfaErr)}</div>` : ''}
    ${S.mfaErr && !e ? '<button class="btn ghost" data-act="retryEnroll">Tekrar dene</button>' : ''}
    <button class="btn ghost small" data-act="signout">Çıkış yap</button>
  </div>`;
}
function viewVerify() {
  return `<div class="card narrow">
    <h2>🔐 Doğrulama kodu</h2>
    <p class="dim">Authenticator uygulamandaki 6 haneli "PC Önerici" kodunu gir.</p>
    <form data-form="verify"><input class="in code" id="code" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="123456" autofocus>
    <button class="btn" ${S.mfaBusy ? 'disabled' : ''}>Giriş yap</button></form>
    ${S.mfaErr ? `<div class="err">${esc(S.mfaErr)}</div>` : ''}
    <button class="btn ghost small" data-act="signout">Farklı hesapla giriş yap</button>
  </div>`;
}

function viewSearch() {
  const f = S.f;
  return `<div class="layout"><div>
    <div class="card" style="margin-top:0">
      <h2>Ne arıyorsun?</h2>
      <form data-form="nl"><input class="in" id="q" value="${esc(S.q)}" placeholder='ör. "50 bine oyun laptopu, en az 16 GB RAM"'>
      <div class="row"><button class="btn small" style="width:100%">Anla ve öner</button><button type="button" class="btn ghost small" style="width:100%" data-act="nlOnly">Sadece filtrele</button></div></form>
      ${S.chips.length ? `<div class="chips" style="margin-top:10px"><span class="dim">Anladığım:</span>${S.chips.map(c => `<span class="badge acc">${esc(c)}</span>`).join('')}</div>` : ''}
    </div>
    <div class="card dim">
      <b style="color:var(--text)">Nasıl puanlıyor?</b><br>
      İşlemci (seri, nesil, H/HX/U eki), ekran kartı (benchmark tablosu, laptopta watt/TGP), RAM ve SSD kullanım amacına göre ağırlıklandırılır.
      🏆 en yüksek puan · 💰 en iyi puan/fiyat (en güçlünün en az %70'i) · ⚖️ ikisinin dengesi. Darboğaz ve dikkat edilecek noktalar her üründe gösterilir.
    </div>
  </div>
  <div class="card" style="margin-top:0">
    <label class="lbl" style="margin-top:0">Bütçe (TL)</label>
    <div class="row"><input class="in" data-bind="min" inputmode="numeric" placeholder="En az" value="${esc(f.min)}"><input class="in" data-bind="max" inputmode="numeric" placeholder="En çok" value="${esc(f.max)}"></div>
    ${chipRow('Tür', 'type', [['hepsi', 'Hepsi'], ['laptop', 'Laptop'], ['desktop', 'Masaüstü']])}
    ${chipRow('Kullanım amacı', 'purpose', Object.entries(PURPOSES).map(([k, v]) => [k, v.label]))}
    ${chipRow('En az RAM', 'minRam', [[0, 'Hepsi'], [8, '8 GB+'], [16, '16 GB+'], [32, '32 GB+']])}
    ${chipRow('En az SSD', 'minSsd', [[0, 'Hepsi'], [256, '256 GB+'], [500, '512 GB+'], [1000, '1 TB+']])}
    ${f.type !== 'desktop' ? chipRow('Ekran (laptop)', 'screen', [['hepsi', 'Hepsi'], ['kucuk', '13–14"'], ['orta', '15–16"'], ['buyuk', '17"+']]) : ''}
    <label class="lbl">Marka</label>
    <div class="chips">${chip('Hepsi', !f.brands.length, 'brand', 'data-v=""')}${BRAND_OPTS.map(b => chip(b, f.brands.includes(b), 'brand', `data-v="${b}"`)).join('')}</div>
    ${f.minGpu ? `<p>En az ekran kartı: <b>${esc(f.minGpu.name)}</b> <button class="linkbtn" data-act="clearGpu">kaldır</button></p>` : ''}
    <label class="lbl"><input type="checkbox" data-check="noRefurb" ${f.noRefurb ? 'checked' : ''}> Yenilenmiş/teşhir ürünleri gizle</label>
    <label class="lbl"><input type="checkbox" checked disabled> Trendyol</label>
    ${premium() ? `<label class="lbl"><input type="checkbox" data-check="hepsiburada" ${f.hepsiburada ? 'checked' : ''}> Hepsiburada</label>`
      : '<label class="lbl">🔒 Hepsiburada <button class="linkbtn" data-act="upgrade">Premium ile aç</button></label>'}
    <button class="btn" data-act="search">Bilgisayar Öner</button>
    <button class="btn ghost small" style="width:100%" data-act="demo">Örnek veriyle dene (internetsiz demo)</button>
  </div></div>`;
}

function viewResults() {
  const r = S.res;
  if (!r) return '<p class="dim">Henüz arama yapmadın.</p>';
  const list = r.list;
  const maxPerf = list.length ? Math.max(...list.map(p => p.perf)) : 1;
  const sorted = [...list].sort(SORTS[S.sort].fn);
  return `
    ${Object.values(r.status).map(s => `<div class="dim">${esc(s.label)}: ${s.count ? `${s.count} ilan çekildi ✓` : `alınamadı ✗ (${esc([...new Set(s.errors)].slice(0, 2).join(', ') || 'bilinmiyor')})`}</div>`).join('')}
    ${r.demo ? `<div class="banner">${r.manualDemo ? 'Demo modu: ' : 'Canlı veri alınamadı. '}ÖRNEK veri gösteriliyor. Bunlar gerçek ilan değil, fiyatlar temsili.</div>` : ''}
    <div class="dim">${list.length} bilgisayar filtrelerine uydu (toplam ${r.parsed} geçerli ilan).</div>
    ${!premium() ? `<button class="linkbtn" style="color:var(--gold);margin:6px 0" data-act="upgrade">⭐ Premium: Hepsiburada + 3 kat ilan + tahmini FPS + fiyat geçmişi</button>` : ''}
    ${!list.length ? '<h2 style="margin-top:20px">Bu filtrelere uyan bilgisayar yok. Bütçeyi genişletip tekrar dene.</h2>' : ''}
    <div class="picks" style="margin-top:12px">${['top', 'value', 'balanced'].filter(k => r.rec[k]).map(k => pickCard(k, r.rec[k], maxPerf)).join('')}</div>
    ${r.rec.top && r.rec.value ? comparePanel(r.rec.top, r.rec.value, '🏆 En güçlü vs 💰 Fiyat/performans') : ''}
    ${list.length ? `<div style="margin-top:22px">
      <button class="linkbtn" style="color:var(--text);font-size:18px;font-weight:700" data-act="showAll">${S.showAll ? '▾' : '▸'} Tüm uygun bilgisayarlar (${list.length})</button>
      ${S.showAll ? `<div class="chips" style="margin-top:10px">${Object.entries(SORTS).map(([k, s]) => chip(s.label, S.sort === k, 'sort', `data-v="${k}"`)).join('')}
        ${signedIn() && !r.demo ? `<button class="chip${S.checkMode ? ' on' : ''}" data-act="checkMode">🧪 Doğruluk kontrolü</button>` : ''}</div>
        <p class="dim">⇄ ile iki ürün seçip karşılaştır.${S.checkMode ? ' Kontrol modunda her ilanın başlığıyla okunan özellikleri karşılaştırıp ✓ ya da ✗ işaretle; sonuç Hesap ekranında yüzde olarak çıkar.' : ''}</p>` : ''}
      ${S.sel.length === 2 ? comparePanel(S.sel[0], S.sel[1], 'Seçtiğin iki bilgisayar') : ''}
      ${S.showAll ? sorted.slice(0, 80).map((p, i) => listItem(p, maxPerf, i)).join('') : ''}
    </div>` : ''}
    <p class="dim" style="margin-top:20px">Puanlar ve FPS değerleri yaklaşıktır (±%25). İşlemci/ekran kartı değerleri uygulamadaki benchmark tablosundan gelir.</p>`;
}
function listItem(p, maxPerf) {
  const on = S.sel.includes(p);
  const done = S.feedbackDone[p.key];
  return `<div class="list-item${on ? ' sel' : ''}">
    <div class="li-top">
      <div style="flex:1">${prodLink(p, `${thumb(p.image)}<div><div class="pname">${esc(p.title)}</div><div style="color:var(--acc);font-weight:700;margin-top:4px">${fmtTL(p.price)} · puan ${Math.round(p.perf / maxPerf * 100)} · ${esc(p.source)}</div></div>`)}</div>
      <div class="li-actions">${favBtn(p)}<button class="round${on ? ' on' : ''}" data-act="sel" data-key="${esc(p.key)}" title="Karşılaştır">${on ? '✓' : '⇄'}</button></div>
    </div>
    ${specLine(p)}${trendLine(p)}${warnList(bottlenecks(p, S.res.purpose).filter(w => w.level === 'warn'))}
    ${S.checkMode ? (done != null ? `<div class="dim" style="color:${done ? 'var(--good)' : 'var(--bad)'}">${done ? '✓ Doğru olarak işaretlendi' : '✗ Hatalı olarak işaretlendi'}</div>`
      : `<div class="row" style="margin-top:8px"><span class="dim">Özellikler doğru mu?</span><button class="btn small" style="background:var(--good)" data-act="fb" data-key="${esc(p.key)}" data-v="1">✓ Doğru</button><button class="btn small" style="background:var(--bad)" data-act="fb" data-key="${esc(p.key)}" data-v="0">✗ Hatalı</button></div>`) : ''}
  </div>`;
}

const fmtDate = s => { try { return new Date(s).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }); } catch { return s; } };
const fmtTime = s => { try { return new Date(s).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch { return s; } };
function viewAccount() {
  if (!signedIn()) {
    return `<div class="card narrow"><h2>Misafir modundasın</h2><p class="dim">Premium, favoriler, fiyat geçmişi ve bildirimler için giriş yapman gerekiyor.</p><button class="btn" data-act="login">Giriş yap / Kayıt ol</button></div>`;
  }
  const pr = premium(), sub = S.sub;
  const feats = [['Kaynaklar', 'Trendyol', 'Trendyol + Hepsiburada'], ['Taranan sayfa', `${PLAN.free.pages}`, `${PLAN.premium.pages} (3 kat ilan)`],
    ['Tahmini oyun FPS', '—', '✓'], ['Fiyat geçmişi', '—', '✓'], ['Favori', `${PLAN.free.favorites}`, 'Sınırsız']];
  return `<div class="layout"><div>
    <div class="card" style="margin-top:0"><b>${esc(S.user.email)}</b><div class="ok" style="margin-top:4px">🔐 İki adımlı doğrulama aktif</div></div>
    <div class="card" style="${pr ? 'border-color:var(--gold)' : ''}">
      <div class="row" style="justify-content:space-between"><h2 style="margin:0">${pr ? '⭐ Premium üyesin' : 'Ücretsiz plan'}</h2><span class="badge${pr ? ' gold' : ''}" style="flex:none">${pr ? 'PREMIUM' : 'ÜCRETSİZ'}</span></div>
      ${pr && sub && sub.current_period_end ? `<p class="dim">${sub.cancel_at_period_end ? 'İptal edildi; ' : 'Yenilenme: '}${fmtDate(sub.current_period_end)}${sub.cancel_at_period_end ? ' tarihine kadar açık' : ''}</p>` : ''}
      <div class="feat" style="margin-top:8px"><span></span><b>Ücretsiz</b><b style="color:var(--gold)">Premium</b></div>
      ${feats.map(([k, a, b]) => `<div class="feat"><span>${k}</span><span>${a}</span><span>${b}</span></div>`).join('')}
      ${!pr && !S.polar.polarConfigured ? '<div class="banner">Ödeme için önce ⚙️ Ayarlar\'dan Polar\'ı bağla (1 dakika).</div>' : ''}
      ${!pr ? `<button class="btn gold" data-act="upgrade" ${S.checkoutBusy ? 'disabled' : ''}>${S.checkoutBusy ? 'Ödeme sayfası hazırlanıyor…' : `Premium'a geç · ${PREMIUM_PRICE_TEXT}`}</button>
        <p class="dim">Ödeme Polar'ın güvenli sayfasında yapılır (test ortamı). Test kartı: <b>4242 4242 4242 4242</b> · ileri bir tarih · herhangi bir CVC. Ödeme onaylanınca bu sayfada bildirim çıkar.</p>` : ''}
    </div>
    <div class="card"><h2>🧪 Ayrıştırma doğruluğu</h2>
      ${S.stats && S.stats.n ? `<p class="dim">Kontrol ettiğin ${S.stats.n} gerçek ilanın ${S.stats.ok} tanesi doğru okundu: <b style="color:var(--good);font-size:18px">%${Math.round(100 * S.stats.ok / S.stats.n)}</b></p>`
        : '<p class="dim">Sonuç listesinde "Doğruluk kontrolü"nü açıp ilanları ✓/✗ ile işaretle; gerçek ilanlardaki doğruluk oranı burada çıkar.</p>'}</div>
    <button class="btn ghost" data-act="signout">Çıkış yap</button>
  </div><div>
    <div class="card" style="margin-top:0"><div class="row" style="justify-content:space-between"><h2 style="margin:0">🔔 Bildirimler</h2><button class="linkbtn" style="flex:none" data-act="refresh">Yenile</button></div>
      ${!S.notifs.length ? '<p class="dim">Henüz bildirim yok.</p>' : ''}
      ${S.notifs.map(n => `<div class="notif"><b style="color:${n.kind === 'payment' ? 'var(--good)' : n.kind === 'warn' ? 'var(--warn)' : 'var(--text)'}">${n.read ? '' : '● '}${esc(n.title)}</b>${n.body ? `<div class="dim">${esc(n.body)}</div>` : ''}<div class="dim" style="font-size:11px">${esc(fmtTime(n.created_at))}</div></div>`).join('')}
    </div>
    <div class="card"><h2>❤️ Favoriler (${S.favs.length}${pr ? '' : `/${PLAN.free.favorites}`})</h2>
      ${!S.favs.length ? "<p class='dim'>Sonuç ekranında 🤍'ye tıklayarak ekleyebilirsin.</p>" : ''}
      ${S.favs.map(fv => `<div class="notif row" style="align-items:center">${prodLink(fv.item, `${thumb(fv.item.image)}<div><div class="pname">${esc(fv.item.title)}</div><div style="color:var(--acc);font-weight:700">${fmtTL(fv.item.price)} · ${esc(fv.item.source)}</div></div>`)}
        <button class="linkbtn" style="flex:none;color:var(--bad)" data-act="fav" data-key="${esc(fv.product_key)}">Sil</button></div>`).join('')}
    </div>
  </div></div>`;
}

function render() {
  const focusId = document.activeElement && document.activeElement.id;
  let body;
  if (S.settings) body = viewSettings();
  else if (S.stage === 'loading') body = '<div class="spinner"></div>';
  else if (S.stage === 'signedOut') body = viewAuth();
  else if (S.stage === 'needsEnroll') body = viewEnroll();
  else if (S.stage === 'needsVerify') body = viewVerify();
  else if (S.busy) body = `<div class="center"><div class="spinner"></div><h2>Siteler taranıyor…</h2>${Object.values(S.live).map(s => `<div class="dim">${esc(s.label)}: ${s.done}/${s.total} sayfa · ${s.count} ilan</div>`).join('')}</div>`;
  else body = { search: viewSearch, results: viewResults, account: viewAccount }[S.tab]();
  app.innerHTML = viewHeader() + `<main class="wrap">${body}</main>`;
  if (focusId) { const el = document.getElementById(focusId); if (el) el.focus(); }
}

// ================= OLAYLAR =================
const keyOf = k => (S.res ? S.res.list.find(p => p.key === k) : null);
const ACTIONS = {
  tab: d => { if (d.v === 'results' && !S.res) return; set({ tab: d.v, settings: false }); if (d.v === 'account' && unread() && S.user) markAllRead(S.user.id).then(() => setTimeout(() => set({ notifs: S.notifs.map(n => ({ ...n, read: true })) }), 1500)).catch(() => {}); },
  settings: () => openSettings(),
  clearPolar: async () => { try { set({ polar: await saveSettings('', '') }); } catch (e) { set({ settingsErr: e.message }); } },
  setf: d => { S.f = { ...S.f, [d.k]: JSON.parse(d.v) }; render(); },
  brand: d => { const b = S.f.brands; S.f = { ...S.f, brands: !d.v ? [] : b.includes(d.v) ? b.filter(x => x !== d.v) : [...b, d.v] }; render(); },
  clearGpu: () => set({ f: { ...S.f, minGpu: null } }),
  search: () => doSearch(S.f),
  demo: () => doSearch(S.f, true),
  nlOnly: () => { S.q = document.getElementById('q').value; if (S.q.trim()) understand(); render(); },
  upgrade: () => upgrade(),
  login: () => goLogin(),
  guest: () => set({ stage: 'guest' }),
  authMode: d => set({ authMode: d.v, authMsg: null }),
  signout: async () => { if (stopRealtime) { stopRealtime(); stopRealtime = null; } await signOut(); Object.assign(S, { sub: null, notifs: [], favs: [], tab: 'search', authMode: 'login', authMsg: null, res: null }); },
  retryEnroll: () => startEnroll(),
  refresh: () => loadUserData(),
  fav: d => toggleFav(d.key),
  sel: d => { const p = keyOf(d.key); if (!p) return; set({ sel: S.sel.includes(p) ? S.sel.filter(x => x !== p) : [...S.sel.slice(-1), p] }); },
  sort: d => set({ sort: d.v }),
  showAll: () => set({ showAll: !S.showAll }),
  checkMode: () => set({ checkMode: !S.checkMode }),
  fb: async d => {
    const p = keyOf(d.key); if (!p) return;
    const ok = d.v === '1';
    set({ feedbackDone: { ...S.feedbackDone, [p.key]: ok } });
    try { await sendFeedback(p, ok); set({ stats: await feedbackStats() }); } catch (e) { toast({ kind: 'error', title: 'Kaydedilemedi', body: e.message }); }
  },
};
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  if (el.tagName === 'A') return;
  e.preventDefault();
  const fn = ACTIONS[el.dataset.act];
  if (fn) fn(el.dataset);
});
document.addEventListener('input', e => {
  const b = e.target.dataset && e.target.dataset.bind;
  if (b) S.f = { ...S.f, [b]: e.target.value.replace(/\D/g, '') };
  if (e.target.id === 'q') S.q = e.target.value;
  if (e.target.id === 'code') e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6);
});
document.addEventListener('change', e => {
  const c = e.target.dataset && e.target.dataset.check;
  if (c) S.f = { ...S.f, [c]: e.target.checked };
});
document.addEventListener('submit', async e => {
  const form = e.target.dataset.form;
  if (!form) return;
  e.preventDefault();
  if (form === 'settings') {
    const token = document.getElementById('polar-token').value.trim();
    const pid = (document.getElementById('polar-product') || {}).value || '';
    if (!token) return set({ settingsErr: 'Polar token\'ını yapıştır.' });
    set({ settingsBusy: true, settingsErr: null });
    try {
      const polar = await saveSettings(token, pid.trim());
      set({ polar, settingsBusy: false, settings: false });
      toast({ kind: 'success', title: 'Polar bağlandı ✓', body: 'Artık Hesap ekranından Premium\'a geçebilirsin.' });
    } catch (err) { set({ settingsBusy: false, settingsErr: err.message }); }
    return;
  }
  if (form === 'nl') { S.q = document.getElementById('q').value; if (S.q.trim()) doSearch(understand()); return; }
  if (form === 'auth') {
    const email = document.getElementById('email').value, pw = document.getElementById('pw').value;
    set({ authBusy: true, authMsg: null });
    try {
      if (S.authMode === 'login') await signIn(email, pw);
      else { const r = await signUp(email, pw); if (r.needsConfirm) S.authMsg = { ok: 'Kayıt tamam! E-postana gelen doğrulama bağlantısına tıkla, sonra giriş yap.' }; }
    } catch (err) { S.authMsg = { err: err.message }; }
    return set({ authBusy: false });
  }
  const code = (document.getElementById('code') || {}).value || '';
  if (code.length !== 6) return set({ mfaErr: '6 haneli kodu gir.' });
  set({ mfaBusy: true, mfaErr: null });
  try {
    if (form === 'enroll') await verifyTotp(S.enroll.factorId, code);
    else await verifyLogin(code);
    S.mfaBusy = false;
    await refreshAuth();
  } catch (err) { set({ mfaBusy: false, mfaErr: err.message }); }
});

// ================= BAŞLAT =================
render();
refreshAuth();
onAuthChange(refreshAuth);
