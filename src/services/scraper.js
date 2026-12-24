// Canlı veri: Trendyol + Hepsiburada. Telefondan doğrudan istek atar (tarayıcı CORS kısıtı yok).
const UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';

// PC sürümünde istekler yerel sunucu (server.js) üzerinden gider: setFetcher ile değiştirilir.
let customFetch = null;
export function setFetcher(fn) { customFetch = fn; }

async function fetchText(url, ms) {
  if (customFetch) return customFetch(url, ms);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms || 15000);
  try {
    const r = await fetch(url, {
      signal: ctrl.signal,
      headers: { Accept: 'application/json, text/html;q=0.9, */*;q=0.8', 'Accept-Language': 'tr-TR,tr;q=0.9', 'User-Agent': UA },
    });
    return { ok: r.ok, status: r.status, text: await r.text() };
  } finally { clearTimeout(timer); }
}

export function parseTrPrice(v) {
  if (v == null) return null;
  if (typeof v === 'number') return v;
  let s = String(v).replace(/[^\d.,]/g, '');
  if (!s) return null;
  if (s.includes(',') && s.includes('.')) s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (s.includes(',')) s = /,\d{1,2}$/.test(s) ? s.replace(',', '.') : s.replace(/,/g, '');
  else if (/\.\d{3}(\.|$)/.test(s)) s = s.replace(/\./g, '');
  const n = parseFloat(s);
  return isFinite(n) ? n : null;
}
const PRICE_KEYS = ['discountedPrice', 'sellingPrice', 'finalPrice', 'salePrice', 'currentPrice', 'price', 'prices', 'lowPrice', 'amount', 'value', 'offers'];
function pickPrice(o, depth) {
  if (o == null || depth > 3) return null;
  if (typeof o !== 'object') return parseTrPrice(o);
  if (Array.isArray(o)) return o.length ? pickPrice(o[0], depth + 1) : null;
  for (const k of PRICE_KEYS) if (o[k] != null) {
    const v = pickPrice(o[k], depth + 1);
    if (v && v > 1000) return v;
  }
  return null;
}
const pickStr = (o, keys) => { for (const k of keys) if (typeof o[k] === 'string' && o[k].trim()) return o[k].trim(); return null; };

const IMG_KEYS = ['imageUrl', 'image', 'images', 'imageUrls', 'thumbnail', 'thumbnailUrl', 'img', 'media', 'medias', 'productImage'];
function pickImage(o, depth) {
  if (o == null || depth > 3) return null;
  if (typeof o === 'string') return /\.(jpe?g|png|webp)|\{size\}|\/ty\d+/i.test(o) ? o : null;
  if (Array.isArray(o)) { for (const x of o.slice(0, 3)) { const v = pickImage(x, depth + 1); if (v) return v; } return null; }
  if (typeof o === 'object') {
    for (const k of [...IMG_KEYS, 'url', 'link', 'src']) if (o[k] != null) { const v = pickImage(o[k], depth + 1); if (v) return v; }
  }
  return null;
}
export function normalizeImage(img, source) {
  if (!img) return '';
  let s = img.replace(/\{size\}|\{width\}/g, '300').replace(/\{height\}/g, '300');
  if (s.startsWith('//')) s = 'https:' + s;
  if (s.startsWith('/')) s = (source === 'Trendyol' ? 'https://cdn.dsmcdn.com' : 'https://productimages.hepsiburada.net') + s;
  return /^https:\/\//.test(s) ? s : '';
}

const PC_HINT = /(\bgb\b|\d\s*gb|ssd|intel|amd|ryzen|core|rtx|gtx|apple|macbook|i[3579][\s-]?\d)/i;
function productFrom(o, base, source) {
  let name = pickStr(o, ['name', 'productName', 'title', 'displayName']);
  if (!name || name.length < 15 || !PC_HINT.test(name)) return null;
  const price = pickPrice(o, 0);
  if (!price || price < 3000 || price > 2000000) return null;
  const brand = (o.brand && typeof o.brand === 'object' ? o.brand.name : typeof o.brand === 'string' ? o.brand : o.brandName) || '';
  if (brand && !name.toLowerCase().startsWith(brand.toLowerCase())) name = brand + ' ' + name;
  let url = pickStr(o, ['url', 'productUrl', 'link', 'href', 'webUrl', 'uri']) || '';
  if (url && url.startsWith('/')) url = base + url;
  if (!/^https:\/\//.test(url)) url = '';
  const rs = o.ratingScore || {};
  const rating = +(rs.averageRating || o.averageRating || o.rating || 0) || null;
  const reviews = +(rs.totalCount || o.reviewCount || o.ratingCount || 0) || null;
  return { title: name.replace(/\s+/g, ' '), price, brand, url, image: normalizeImage(pickImage(o, 0), source), rating, reviews, source };
}

function walk(node, out, base, source, depth, budget) {
  if (!node || depth > 14 || budget.n-- <= 0) return;
  if (Array.isArray(node)) { for (const x of node) walk(x, out, base, source, depth + 1, budget); return; }
  if (typeof node !== 'object') return;
  const p = productFrom(node, base, source);
  if (p) { out.push(p); return; }
  for (const k in node) walk(node[k], out, base, source, depth + 1, budget);
}

function matchBrace(s, i) {
  let d = 0, inStr = false, esc = false;
  for (let j = i; j < s.length; j++) {
    const c = s[j];
    if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true;
    else if (c === '{') d++;
    else if (c === '}') { d--; if (d === 0) return j; }
  }
  return -1;
}
// HTML içindeki JSON bloklarını bulur (ld+json, __NEXT_DATA__, window.X = {...})
function jsonBlobs(html) {
  const blobs = [];
  const scripts = html.match(/<script[^>]*>[\s\S]*?<\/script>/gi) || [];
  for (const sc of scripts) {
    const body = sc.replace(/^<script[^>]*>/i, '').replace(/<\/script>$/i, '').trim();
    if (body.length < 200) continue;
    if (/^[\[{]/.test(body)) { try { blobs.push(JSON.parse(body)); continue; } catch (e) {} }
    let from = 0;
    for (let tries = 0; tries < 5; tries++) {
      const eq = body.indexOf('{', from);
      if (eq < 0) break;
      const end = matchBrace(body, eq);
      if (end < 0) break;
      if (end - eq > 500) { try { blobs.push(JSON.parse(body.slice(eq, end + 1))); } catch (e) {} }
      from = end + 1;
    }
  }
  return blobs;
}

export function extractProducts(text, base, source) {
  const out = [], budget = { n: 300000 };
  const trimmed = text.trim();
  if (/^[\[{]/.test(trimmed)) { try { walk(JSON.parse(trimmed), out, base, source, 0, budget); } catch (e) {} }
  if (!out.length) for (const b of jsonBlobs(text)) walk(b, out, base, source, 0, budget);
  return out;
}

export const SOURCES = {
  trendyol: {
    label: 'Trendyol', base: 'https://www.trendyol.com',
    urls: (q, p, f) => {
      const prc = `${f.min || 0}-${f.max || 9999999}`;
      const e = encodeURIComponent(q);
      return [
        `https://public.trendyol.com/discovery-web-searchgw-service/v2/api/infinite-scroll/sr?q=${e}&qt=${e}&st=${e}&os=1&pi=${p}&prc=${prc}&culture=tr-TR&userGenderId=1&pId=0&scoringAlgorithmId=2&categoryRelevancyEnabled=false&isLegalRequirementConfirmed=false&searchStrategyType=DEFAULT&productStampType=TypeA`,
        `https://www.trendyol.com/sr?q=${e}&qt=${e}&st=${e}&os=1&pi=${p}&prc=${prc}`,
      ];
    },
  },
  hepsiburada: {
    label: 'Hepsiburada', base: 'https://www.hepsiburada.com',
    urls: (q, p) => [`https://www.hepsiburada.com/ara?q=${encodeURIComponent(q)}${p > 1 ? '&sayfa=' + p : ''}`],
  },
};

export function buildQueries(f) {
  const brandPrefix = f.brands && f.brands.length === 1 ? f.brands[0].toLowerCase() + ' ' : '';
  const qs = [];
  if (f.type !== 'desktop') qs.push(brandPrefix + 'laptop');
  if (f.type !== 'laptop') qs.push(brandPrefix + 'masaüstü bilgisayar');
  if (f.purpose === 'oyun') qs.push(brandPrefix + (f.type === 'desktop' ? 'oyun bilgisayarı rtx' : 'oyun laptop rtx'));
  if (f.minGpu) qs.push(brandPrefix + f.minGpu.name.toLowerCase() + (f.type === 'desktop' ? ' bilgisayar' : ' laptop'));
  return qs;
}

// opts: { pages, sources:{trendyol,hepsiburada} }
export async function scrapeAll(f, opts, onStatus) {
  const queries = buildQueries(f);
  const pages = Array.from({ length: opts.pages || 1 }, (_, i) => i + 1);
  const all = [];
  const status = {};
  const jobs = [];
  for (const key of Object.keys(SOURCES)) {
    if (!opts.sources[key]) continue;
    const src = SOURCES[key];
    status[key] = { label: src.label, count: 0, errors: [], done: 0, total: queries.length * pages.length };
    for (const q of queries) for (const p of pages) jobs.push((async () => {
      let got = [];
      for (const url of src.urls(q, p, f)) {
        try {
          const r = await fetchText(url, 15000);
          if (!r.ok) { status[key].errors.push(`HTTP ${r.status}`); continue; }
          got = extractProducts(r.text, src.base, src.label);
          if (got.length) break;
          status[key].errors.push('ürün bulunamadı');
        } catch (e) {
          status[key].errors.push(e && e.name === 'AbortError' ? 'zaman aşımı' : 'bağlantı hatası');
        }
      }
      all.push(...got);
      status[key].count += got.length;
      status[key].done++;
      onStatus && onStatus({ ...status });
    })());
  }
  await Promise.all(jobs);
  return { items: all, status };
}
