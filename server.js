// PC Önerici — PC sürümü. Ek paket gerektirmez (Node.js 18+). Çalıştırma: BASLAT.bat ya da "node server.js".
// - web/ arayüzünü ve src/ motorunu tarayıcıya sunar
// - Trendyol/Hepsiburada isteklerini tarayıcı adına yapar (tarayıcının CORS engeline takılmaz)
// - Hesap, 2FA (TOTP), Polar aboneliği ve anlık bildirimleri yerel olarak yönetir (server/ klasörü)
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, normalize, extname, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { exec } from 'node:child_process';
import { openStore } from './server/store.js';
import { makePolar, makeFakePolar } from './server/polar.js';
import { createApi } from './server/api.js';

const ROOT = dirname(fileURLToPath(import.meta.url));
const START_PORT = Number(process.env.PORT) || 5173;
const SHOP_HOSTS = ['public.trendyol.com', 'www.trendyol.com', 'apigw.trendyol.com', 'www.hepsiburada.com'];
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };

let port = START_PORT;
const store = openStore();
const fakePolar = process.env.PCO_FAKE_POLAR ? makeFakePolar(() => `http://localhost:${port}`) : null;
const api = createApi({ store, polar: fakePolar || makePolar() });

// ---------- mağaza vekili ----------
async function fakeShop(url) {
  if (new URL(url).hostname.includes('hepsiburada')) return { ok: false, status: 403, text: 'blocked' };
  return { ok: true, status: 200, text: await readFile(join(ROOT, 'tests/fixtures/shop-trendyol.json'), 'utf8') };
}
async function shopProxy(target) {
  let u;
  try { u = new URL(target); } catch { return { ok: false, status: 400, text: 'geçersiz adres' }; }
  if (u.protocol !== 'https:' || !SHOP_HOSTS.includes(u.hostname)) return { ok: false, status: 403, text: 'izin verilmeyen site' };
  if (process.env.PCO_FAKE_SHOP) return fakeShop(target);
  try {
    const r = await fetch(u, {
      headers: { 'User-Agent': UA, Accept: 'application/json, text/html;q=0.9, */*;q=0.8', 'Accept-Language': 'tr-TR,tr;q=0.9' },
      signal: AbortSignal.timeout(15000),
    });
    return { ok: r.ok, status: r.status, text: await r.text() };
  } catch (e) {
    return { ok: false, status: 0, text: e.name === 'TimeoutError' ? 'zaman aşımı' : 'bağlantı hatası' };
  }
}

// ---------- statik dosyalar ----------
async function serveFile(res, urlPath) {
  const isSrc = urlPath.startsWith('/src/');
  const base = join(ROOT, isSrc ? 'src' : 'web');
  const rel = urlPath === '/' ? 'index.html' : decodeURIComponent(urlPath).replace(isSrc ? /^\/src\/+/ : /^\/+/, '');
  const file = normalize(join(base, rel));
  if (!file.startsWith(base + sep)) { res.writeHead(403); return res.end(); }
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(body);
  } catch {
    res.writeHead(404); res.end('Bulunamadı');
  }
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', c => { size += c.length; if (size > 1e6) { reject(new Error('çok büyük')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch { resolve({}); } });
    req.on('error', reject);
  });
}

// Test için sahte Polar ödeme sayfası
function fakePolarPage(req, res, url) {
  const m = url.pathname.match(/^\/sahte-polar\/([\w-]+)(\/ode)?$/);
  if (!m || !fakePolar.checkouts[m[1]]) { res.writeHead(404); return res.end(); }
  if (m[2] && req.method === 'POST') fakePolar.pay(m[1]);
  const paid = fakePolar.checkouts[m[1]].status === 'succeeded';
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(`<!doctype html><meta charset="utf-8"><title>Sahte Polar</title><body style="font-family:sans-serif;padding:40px">
    <h1>Polar (TEST) — PC Önerici Premium · 4,99 $</h1>
    ${paid ? '<p id="ok">Ödeme başarılı. Uygulamaya dönebilirsin.</p>' :
    `<form method="post" action="/sahte-polar/${m[1]}/ode"><input name="kart" value="4242 4242 4242 4242"><button id="pay">Öde</button></form>`}</body>`);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (fakePolar && url.pathname.startsWith('/sahte-polar/')) return fakePolarPage(req, res, url);
  if (url.pathname.startsWith('/api/')) {
    if (req.method !== 'GET') {
      // Başka sitelerin bu yerel sunucuya istek atmasını engelle
      const origin = req.headers.origin;
      if (origin && origin !== `http://${req.headers.host}`) { res.writeHead(403); return res.end(); }
    }
    if (url.pathname === '/api/fetch') {
      const out = await shopProxy(url.searchParams.get('url') || '');
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify(out));
    }
    let body = {};
    if (req.method === 'POST') { try { body = await readBody(req); } catch { res.writeHead(413); return res.end(); } }
    return api.handle(req, res, body);
  }
  if (req.method !== 'GET') { res.writeHead(405); return res.end(); }
  return serveFile(res, url.pathname);
});

function listen(p) {
  server.once('error', e => {
    if (e.code === 'EADDRINUSE' && p < START_PORT + 20) return listen(p + 1);
    console.error('Sunucu başlatılamadı:', e.message);
    process.exit(1);
  });
  server.listen(p, '127.0.0.1', () => {
    port = p;
    const addr = `http://localhost:${p}`;
    console.log(`\n  PC Önerici çalışıyor: ${addr}\n  Veriler: ${store.file}\n  Bu pencereyi kapatırsan uygulama durur.\n`);
    if (!process.env.NO_OPEN) {
      const cmd = process.platform === 'win32' ? `start "" "${addr}"` : process.platform === 'darwin' ? `open "${addr}"` : `xdg-open "${addr}"`;
      exec(cmd, () => {});
    }
  });
}
listen(START_PORT);
