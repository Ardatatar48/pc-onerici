// Doğal dille arama: "50 bine oyun laptopu, en az 16 GB RAM" → filtreler
import { normTitle, gpuLookup } from './parse.js';
import { BRANDS } from '../data/benchmarks.js';

// "50 bin", "50k", "50.000", "45.999 TL" → sayı (TL)
function amounts(t) {
  const out = [];
  const re = /(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?)\s*(bin|k\b|b\b|tl|₺|lira)?/g;
  let m;
  while ((m = re.exec(t))) {
    const rawNum = m[1];
    let unit = m[2] || '';
    const after = t.slice(m.index + m[0].length, m.index + m[0].length + 6);
    if (/^\s*(gb|tb|hz|inç|inc|"|w\b|\.? ?nesil)/.test(after) || /^(gb|tb)/.test(after)) continue;
    let v;
    if (/^\d{1,3}([.,]\d{3})+$/.test(rawNum)) v = +rawNum.replace(/[.,]/g, '');
    else v = parseFloat(rawNum.replace(',', '.'));
    if (unit === 'bin' || unit === 'k' || unit === 'b') v *= 1000;
    else if (!unit && v < 1000) continue; // "16", "4060" gibi sayılar para değil
    if (/^(rtx|gtx|rx|i\d|ryzen|core)/.test(t.slice(Math.max(0, m.index - 6), m.index).trim().split(' ').pop() || '')) continue;
    if (v >= 3000 && v <= 2000000) out.push({ v, idx: m.index, end: m.index + m[0].length });
  }
  return out;
}

export function parseQuery(text) {
  const t = normTitle(text);
  const f = {};
  const chips = [];
  // --- Bütçe ---
  const am = amounts(t);
  const rng = t.match(/(\d+(?:[.,]\d+)?)\s*(?:-|–|ile|ve)\s*(\d+(?:[.,]\d+)?)\s*(bin|k)\b/);
  if (rng) {
    const a = parseFloat(rng[1].replace(',', '.')) * 1000, b = parseFloat(rng[2].replace(',', '.')) * 1000;
    f.min = Math.min(a, b); f.max = Math.max(a, b);
  } else if (am.length >= 2 && /arası|arasi|ile|-|ve/.test(t.slice(am[0].end, am[1].idx + 1))) {
    f.min = Math.min(am[0].v, am[1].v); f.max = Math.max(am[0].v, am[1].v);
  } else if (am.length) {
    const a = am[0];
    const before = t.slice(Math.max(0, a.idx - 14), a.idx);
    const after = t.slice(a.end, a.end + 16);
    if (/en az|minimum|min\b/.test(before) || /^\s*'?\s*(?:den|dan|ten|tan)?\s*(üstü|ustu|fazla|yukarı|yukari|pahalı)/.test(after)) f.min = a.v;
    else f.max = a.v;
  }
  if (f.min && f.max) chips.push(`${Math.round(f.min / 1000)}–${Math.round(f.max / 1000)} bin TL`);
  else if (f.max) chips.push(`en çok ${Math.round(f.max / 1000)} bin TL`);
  else if (f.min) chips.push(`en az ${Math.round(f.min / 1000)} bin TL`);
  // --- Amaç ---
  if (/oyun|gaming|game|valorant|cs2|fps/.test(t)) f.purpose = 'oyun';
  else if (/yazılım|yazilim|kod|programla|developer|geliştir|gelistir/.test(t)) f.purpose = 'yazilim';
  else if (/video|montaj|edit|tasarım|tasarim|render|3d|photoshop|premiere/.test(t)) f.purpose = 'video';
  else if (/ofis|okul|öğrenci|ogrenci|ders|ödev|odev|word|excel|internet/.test(t)) f.purpose = 'ofis';
  if (f.purpose) chips.push({ oyun: 'Oyun', yazilim: 'Yazılım', video: 'Video/Tasarım', ofis: 'Ofis/Okul' }[f.purpose]);
  // --- Tür ---
  if (/laptop|dizüstü|dizustu|notebook|taşınabilir|tasinabilir|macbook/.test(t)) f.type = 'laptop';
  else if (/masaüstü|masaustu|kasa|desktop|\bpc\b|sistem/.test(t)) f.type = 'desktop';
  if (f.type) chips.push(f.type === 'laptop' ? 'Laptop' : 'Masaüstü');
  // --- RAM / SSD ---
  let m = t.match(/(\d{1,3})\s*gb\s*(?:ram|bellek|ddr)/) || t.match(/(?:ram|bellek)\s*[:\-]?\s*(\d{1,3})\s*gb/);
  if (m && [8, 12, 16, 24, 32, 64].includes(+m[1])) { f.minRam = +m[1]; chips.push(`${m[1]} GB+ RAM`); }
  m = t.match(/(\d+)\s*(tb|gb)\s*(?:ssd|depolama|hafıza|hafiza)/) || t.match(/(?:ssd|depolama)\s*(\d+)\s*(tb|gb)/) || t.match(/(\d)\s*tb/);
  if (m) {
    const gb = m[2] === 'gb' ? +m[1] : +m[1] * 1024;
    f.minSsd = gb >= 1000 ? 1000 : gb >= 500 ? 500 : gb;
    chips.push(`${gb >= 1024 ? gb / 1024 + ' TB' : gb + ' GB'}+ SSD`);
  }
  // --- Ekran kartı alt sınırı: "en az rtx 4060" ---
  m = t.match(/(rtx|gtx)\s*-?\s*(\d{4})(?:\s*(ti))?/);
  if (m) {
    const key = m[1] + m[2] + (m[3] ? 'ti' : '');
    const raw = gpuLookup(key, f.type !== 'desktop');
    if (raw) { f.minGpu = { name: `${m[1].toUpperCase()} ${m[2]}${m[3] ? ' Ti' : ''}`, raw }; chips.push(`${f.minGpu.name} ve üstü`); }
  }
  // --- Ekran ---
  m = t.match(/(1[3-8])(?:[.,]\d)?\s*(?:"|inç|inc|inch)/);
  if (/küçük|kucuk|hafif|kompakt/.test(t) || (m && +m[1] <= 14)) f.screen = 'kucuk';
  else if (m && +m[1] >= 17) f.screen = 'buyuk';
  else if (m) f.screen = 'orta';
  if (f.screen) chips.push({ kucuk: '13–14"', orta: '15–16"', buyuk: '17"+' }[f.screen]);
  // --- Marka ---
  const brands = [];
  for (const [k, v] of BRANDS) if (new RegExp(`(^|[^a-z0-9])${k}([^a-z0-9]|$)`).test(t) && !brands.includes(v)) brands.push(v);
  if (brands.length) { f.brands = brands; chips.push(brands.join(', ')); }
  if (/yenilenmiş|yenilenmis|ikinci el|2\. el/.test(t)) f.noRefurb = false;
  return { filters: f, chips };
}
