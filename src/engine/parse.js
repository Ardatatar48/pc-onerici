// İlan başlığından donanım özelliklerini çıkaran ayrıştırıcı (parser).
import { GPU_DESK, GPU_LAP, IGPU, INTEL_TIER, INTEL_GEN_ADJ, AMD_TIER, BRANDS } from '../data/benchmarks.js';

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function normTitle(s) {
  return (' ' + String(s || '') + ' ')
    .toLowerCase()
    .replace(/[™®©]/g, '')
    .replace(/\u0130/g, 'i').replace(/ı/g, 'i')
    .replace(/[“”″]/g, '"')
    .replace(/\s+/g, ' ');
}

// ---------- İşlemci ----------
function intelGen(num) {
  if (num.length === 5) return +num.slice(0, 2);
  if (num[0] === '1' && '01234'.includes(num[1])) return +num.slice(0, 2);
  return +num[0];
}
const INTEL_DESK_SUF = ['', 'k', 'kf', 'f', 't', 'ks'];
function intelSufAdj(suf, desktop) {
  if (desktop) return { k: 12, kf: 12, ks: 14, f: 6, '': 6, t: -2 }[suf] ?? 0;
  if (suf === 'hx') return 10;
  if (suf === 'h' || suf === 'hk' || suf === 'hs') return 4;
  if (suf === 'p' || suf === 'v') return 0;
  if (suf === 'u') return -8;
  if (/^g[5-7]$/.test(suf)) return -6;
  if (/^g[1-4]$/.test(suf)) return -9;
  if (suf === 'y') return -14;
  return 0;
}
function mkCpu(name, score, desktop, extra) {
  return Object.assign({ name, score: Math.round(clamp(score, 5, 100)), desktop }, extra || {});
}

export function parseCpu(title) {
  const t = normTitle(title);
  let m;
  if (/apple|macbook|imac|mac mini/.test(t) && (m = t.match(/\bm([1-5])(?:\s*(pro|max|ultra))?\b/))) {
    const g = +m[1], v = m[2] || '';
    const s = { 1: 60, 2: 66, 3: 72, 4: 78, 5: 84 }[g] + ({ pro: 12, max: 18, ultra: 24 }[v] || 0);
    return mkCpu(`Apple M${g}${v ? ' ' + v[0].toUpperCase() + v.slice(1) : ''}`, s, /imac|mac mini|mac studio/.test(t), { vendor: 'apple', gen: g, variant: v });
  }
  if ((m = t.match(/snapdragon\s*x\s*(elite|plus)?/))) {
    return mkCpu(`Snapdragon X ${m[1] === 'plus' ? 'Plus' : 'Elite'}`, m[1] === 'plus' ? 62 : 70, false, { vendor: 'qc' });
  }
  if ((m = t.match(/ultra\s*([579])[\s-]*(\d{3})([a-z]{0,2})\b/))) {
    const tier = +m[1], num = m[2], suf = m[3];
    const desktop = ['', 'k', 'kf', 'f'].includes(suf);
    let s = { 5: 62, 7: 72, 9: 82 }[tier] + (num[0] >= '2' ? 5 : 0);
    s += desktop ? ({ k: 12, kf: 12, f: 6, '': 6 }[suf]) : ({ hx: 10, h: 2, u: -8, v: 0 }[suf] ?? 0);
    return mkCpu(`Intel Core Ultra ${tier} ${num}${suf.toUpperCase()}`, s, desktop, { vendor: 'intel', ultra: true, series: +num[0], suf, tier });
  }
  if ((m = t.match(/(?:^|[^a-z0-9])i([3579])[\s-]*(\d{4,5})([a-z]{0,2}\d?)(?![a-z0-9])/))) {
    const tier = +m[1], num = m[2], suf = m[3];
    const gen = intelGen(num);
    const desktop = INTEL_DESK_SUF.includes(suf);
    const s = INTEL_TIER[tier] + (INTEL_GEN_ADJ[gen] ?? (gen > 14 ? 8 : -26)) + intelSufAdj(suf, desktop);
    return mkCpu(`Intel Core i${tier}-${num}${suf.toUpperCase()}`, s, desktop, { vendor: 'intel', tier, gen, suf });
  }
  if ((m = t.match(/core\s*([357])\s+(\d{3})([a-z]{0,2})\b/))) {
    const tier = +m[1], num = m[2], suf = m[3];
    const s = { 3: 40, 5: 52, 7: 62 }[tier] + (num[0] === '2' ? 4 : 0) + intelSufAdj(suf, false);
    return mkCpu(`Intel Core ${tier} ${num}${suf.toUpperCase()}`, s, false, { vendor: 'intel', tier, gen: 15, suf });
  }
  if ((m = t.match(/ryzen\s*ai\s*max\+?\s*(?:pro\s*)?(\d{3})/))) {
    return mkCpu(`AMD Ryzen AI Max ${m[1]}`, 95, false, { vendor: 'amd', ai: true, tier: 9 });
  }
  if ((m = t.match(/ryzen\s*ai\s*([579])\s*(?:pro\s*)?(hx\s*)?(\d{3})/))) {
    const tier = +m[1], hx = !!m[2];
    const s = { 5: 66, 7: 72, 9: 84 }[tier] + (hx ? 6 : 0);
    return mkCpu(`AMD Ryzen AI ${tier}${hx ? ' HX' : ''} ${m[3]}`, s, false, { vendor: 'amd', ai: true, tier, suf: hx ? 'hx' : '' });
  }
  let tier = null, num = null, suf = '';
  if ((m = t.match(/(?:ryzen|(?:^|[^a-z0-9])r)\s*([3579])\s*(?:pro\s*)?[\s-]*(\d{4})\s*([a-z0-9]{0,3})(?![a-z0-9])/))) {
    tier = +m[1]; num = m[2]; suf = m[3];
  } else if ((m = t.match(/\bamd\s+(\d{4})([a-z0-9]{0,3})(?![a-z0-9])/))) {
    num = m[1]; suf = m[2]; tier = { 9: 9, 8: 7, 7: 7, 6: 5, 5: 5, 4: 5, 3: 3 }[num[1]] || 5;
  }
  if (num) {
    const desktop = ['', 'x', 'x3d', 'g', 'gt', 'f', 'xt', 'ge'].includes(suf);
    let a;
    if (desktop) a = { 1: -25, 2: -20, 3: -12, 4: -8, 5: -2, 7: 8, 8: 4, 9: 12 }[num[0]] ?? 0;
    else if (num[0] === '8') a = 5;
    else if (num[0] === '7') a = { 2: -14, 3: -4, 4: 4, 5: 4 }[num[2]] ?? 0;
    else a = { 3: -16, 4: -9, 5: -4, 6: 0 }[num[0]] ?? -10;
    const sa = desktop ? ({ x3d: 10, x: 6, xt: 6, '': 4, g: 2, f: 2 }[suf] ?? 2) : ({ hx: 10, hs: 4, h: 4, u: -6 }[suf] ?? 0);
    const s = AMD_TIER[tier] + a + sa;
    const old = desktop ? +num[0] <= 3 : +num[0] <= 4 || (num[0] === '7' && num[2] === '2');
    return mkCpu(`AMD Ryzen ${tier} ${num}${suf.toUpperCase()}`, s, desktop, { vendor: 'amd', tier, num, suf, old });
  }
  const tm = t.match(/(?:^|[^a-z0-9])i([3579])(?![0-9])/);
  const gm = t.match(/(\d{1,2})\s*\.?\s*(?:nesil|gen\b|th gen)/);
  if (tm && gm) {
    const tierN = +tm[1], gen = +gm[1];
    const s = INTEL_TIER[tierN] + (INTEL_GEN_ADJ[gen] ?? -20);
    return mkCpu(`Intel Core i${tierN} (${gen}. nesil)`, s, null, { vendor: 'intel', tier: tierN, gen, suf: '?' });
  }
  if ((m = t.match(/\b(n100|n150|n200|n95|n97|n300|n305)\b/))) return mkCpu(`Intel ${m[1].toUpperCase()}`, 22, null, { vendor: 'intel', low: true });
  if (/celeron|pentium|\bn4\d{3}\b|\bn5\d{3}\b|\bn6\d{3}\b|athlon/.test(t)) return mkCpu('Celeron/Pentium/Athlon', 12, null, { vendor: 'low', low: true });
  return null;
}

// ---------- Ekran kartı ----------
export function gpuLookup(key, laptop) {
  if (laptop) return GPU_LAP[key] ?? (GPU_DESK[key] != null ? GPU_DESK[key] * 0.72 : null);
  return GPU_DESK[key] ?? (GPU_LAP[key] != null ? GPU_LAP[key] / 0.72 : null);
}

export function inferIgpu(cpu) {
  if (!cpu) return { name: 'Dahili grafik', raw: 2, integrated: true };
  if (cpu.vendor === 'apple') {
    const raw = { 1: 7, 2: 9, 3: 11, 4: 12, 5: 14 }[cpu.gen] + ({ pro: 8, max: 20, ultra: 30 }[cpu.variant] || 0);
    return { name: `${cpu.name} GPU`, raw, integrated: true };
  }
  if (cpu.vendor === 'intel') {
    if (cpu.ultra) {
      if (cpu.series === 2 && cpu.suf === 'v') return { name: 'Intel Arc 140V', raw: 10, integrated: true };
      if (cpu.suf === 'h') return { name: 'Intel Arc (dahili)', raw: 8, integrated: true };
      return { name: 'Intel dahili grafik', raw: 4, integrated: true };
    }
    // UHD'li H serisi istisnaları (ör. i5-12450H, i5-13420H)
    const uhdOnly = /-(12450h|13420h|12450hx|13450hx)$/i.test(cpu.name);
    if (!cpu.desktop && cpu.gen >= 11 && cpu.tier >= 5 && cpu.suf !== 'hx' && !uhdOnly) return { name: 'Intel Iris Xe', raw: 4, integrated: true };
    return { name: 'Intel UHD', raw: 2, integrated: true };
  }
  if (cpu.vendor === 'amd') {
    if (cpu.ai) return cpu.tier >= 9 ? { name: 'Radeon 890M', raw: 11, integrated: true } : { name: 'Radeon 880M', raw: 9.5, integrated: true };
    const n = cpu.num || '';
    if (!cpu.desktop && (n[0] === '8' || (n[0] === '7' && n[2] === '4' && cpu.suf !== 'hx')))
      return cpu.tier >= 7 ? { name: 'Radeon 780M', raw: 9, integrated: true } : { name: 'Radeon 760M', raw: 7, integrated: true };
    if (!cpu.desktop && (n[0] === '6' || (n[0] === '7' && n[2] === '3' && n[3] === '5'))) return { name: 'Radeon 680M', raw: 7, integrated: true };
    if (cpu.desktop && cpu.suf === 'g') return { name: 'Radeon (dahili)', raw: 6, integrated: true };
    return { name: 'Radeon (dahili)', raw: 3, integrated: true };
  }
  return { name: 'Dahili grafik', raw: 2, integrated: true };
}

// Laptop GPU'larında TGP (watt): "RTX 4060 140W" ya da "TGP 115W"
export function parseTgp(t, gpu) {
  if (!gpu || gpu.integrated || gpu.idx == null) return null;
  let m = t.match(/tgp\s*[:\-]?\s*(\d{2,3})\s*w/) || t.match(/(\d{2,3})\s*w\s*tgp/);
  if (!m) {
    const after = t.slice(gpu.idx + gpu.len, gpu.idx + gpu.len + 28);
    m = after.match(/(\d{2,3})\s*w(?:att)?\b(?!\s*(adapt|şarj|sarj|güç|guc|charger))/);
  }
  const v = m ? +m[1] : null;
  return v >= 35 && v <= 175 ? v : null;
}

export function parseGpu(title, laptop, cpu) {
  const t = normTitle(title);
  let m, g = null;
  if ((m = t.match(/(rtx|gtx)\s*-?\s*(\d{4})(?:\s*(ti\s*super|ti|super))?/))) {
    const sfx = m[3] ? m[3].replace(/\s+/g, '') : '';
    const key = m[1] + m[2] + ({ tisuper: 'tis', ti: 'ti', super: 's' }[sfx] || '');
    const raw = gpuLookup(key, laptop) ?? gpuLookup(m[1] + m[2], laptop);
    const nice = `${m[1].toUpperCase()} ${m[2]}${sfx === 'tisuper' ? ' Ti Super' : sfx === 'ti' ? ' Ti' : sfx === 'super' ? ' Super' : ''}`;
    g = { name: nice, raw: raw ?? 15, integrated: false, idx: m.index, len: m[0].length, unknown: raw == null };
  } else if ((m = t.match(/\brx\s*-?\s*(\d{3,4})\s*(m\s*xt|xtx|xt|gre|m|s)?(?![a-z0-9])/))) {
    const sfx = (m[2] || '').replace(/\s+/g, '');
    const raw = gpuLookup('rx' + m[1] + sfx, laptop);
    const sfxName = { mxt: 'M XT', xtx: ' XTX', xt: ' XT', gre: ' GRE', m: 'M', s: 'S' }[sfx] || '';
    g = { name: `RX ${m[1]}${sfxName}`, raw: raw ?? 15, integrated: false, idx: m.index, len: m[0].length, unknown: raw == null };
  } else if ((m = t.match(/\barc\s*(a\d{3}m?|b\d{3})\b/))) {
    const raw = gpuLookup('arc' + m[1], laptop);
    g = { name: `Intel Arc ${m[1].toUpperCase()}`, raw: raw ?? 12, integrated: false, idx: m.index, len: m[0].length, unknown: raw == null };
  } else if ((m = t.match(/\bmx\s*(\d{3})\b/))) {
    g = { name: `MX${m[1]}`, raw: GPU_LAP['mx' + m[1]] ?? 4, integrated: false, idx: m.index, len: m[0].length };
  } else {
    for (const [re, raw, name] of IGPU) {
      const mm = t.match(re);
      if (mm) { g = { name, raw, integrated: true, idx: mm.index, len: mm[0].length }; break; }
    }
  }
  if (!g) return Object.assign(inferIgpu(cpu), { inferred: true });
  if (laptop && !g.integrated) {
    const tgp = parseTgp(t, g);
    if (tgp) {
      g.tgp = tgp;
      g.baseRaw = g.raw;
      g.raw = g.raw * clamp(1 + (tgp - 100) * 0.0025, 0.85, 1.1);
    }
  }
  return g;
}

// ---------- RAM / SSD / ekran ----------
const RAM_SET = [4, 8, 12, 16, 18, 20, 24, 32, 36, 40, 48, 64, 96, 128];
export function parseSsd(t) {
  const toGb = (n, u) => Math.round(parseFloat(String(n).replace(',', '.')) * (u === 'tb' ? 1024 : 1));
  let m = t.match(/(\d+(?:[.,]\d+)?)\s*(tb|gb)\s*(?:m\.?2\s*)?(?:nvme\s*)?(?:pcie\s*)?(?:gen\s*\d\s*)?ssd/) ||
          t.match(/ssd\s*[:\-]?\s*(\d+(?:[.,]\d+)?)\s*(tb|gb)/);
  if (m) return toGb(m[1], m[2]);
  let best = null;
  const re = /(^|[^\d])(\d+(?:[.,]\d+)?)\s*(tb|gb)/g;
  while ((m = re.exec(t))) {
    const v = toGb(m[2], m[3]);
    if (m[3] === 'tb' || [128, 240, 250, 256, 480, 500, 512, 1000].includes(v)) best = Math.max(best || 0, v);
  }
  return best;
}
export function parseRam(t, ssd, gpu) {
  let m = t.match(/(^|[^\d])(\d{1,3})\s*gb\s*(?:lp)?(?:ddr\s*\d+x?|ram|bellek|unified)/) ||
          t.match(/(?:ram|bellek)\s*[:\-]?\s*()(\d{1,3})\s*gb/);
  if (m && RAM_SET.includes(+m[2])) return +m[2];
  const re = /(^|[^\d])(\d{1,3})\s*gb/g;
  while ((m = re.exec(t))) {
    const v = +m[2];
    if (!RAM_SET.includes(v) || v === ssd) continue;
    const pos = m.index + m[1].length, end = m.index + m[0].length;
    if (gpu && gpu.idx != null && !gpu.integrated) {
      if (end <= gpu.idx && /^\s*(gddr\d+x?\s*)?(nvidia\s*)?(geforce\s*)?$/.test(t.slice(end, gpu.idx))) continue;
      if (pos >= gpu.idx + gpu.len && pos - (gpu.idx + gpu.len) <= 12) continue;
    }
    return v;
  }
  return null;
}
export function parseScreen(t) {
  let m = t.match(/(\d{2}(?:[.,]\d{1,2})?)\s*(?:"|''|inç|inc\b|inch|in\b|’’)/);
  let v = m ? parseFloat(m[1].replace(',', '.')) : null;
  if (!(v >= 10 && v <= 19)) {
    m = t.match(/(?:^|[^\d.,])(13[.,][346]|14[.,][05]|15[.,][36]|16[.,][01]|17[.,]3|18[.,]0)(?![\d])/);
    v = m ? parseFloat(m[1].replace(',', '.')) : null;
  }
  return v;
}
export function parseHz(t) {
  const m = t.match(/(\d{2,3})\s*hz/);
  const v = m ? +m[1] : null;
  return v >= 60 && v <= 540 ? v : null;
}
export function detectType(t, screen, cpu) {
  if (/laptop|notebook|dizüstü|dizustu|macbook|ultrabook/.test(t)) return 'laptop';
  if (/masaüstü|masaustu|desktop|kasa\b|tower|mini pc|all in one|\baio\b|imac|mac mini|gaming pc|oyun pc|\bpc\b/.test(t)) return 'desktop';
  if (screen) return 'laptop';
  return cpu && cpu.desktop ? 'desktop' : 'laptop';
}
const wordRe = k => new RegExp(`(^|[^a-z0-9])${k}([^a-z0-9]|$)`);
export function detectBrand(t, given) {
  if (given) {
    const g = normTitle(given);
    for (const [k, v] of BRANDS) if (wordRe(k).test(g)) return v;
  }
  for (const [k, v] of BRANDS) if (wordRe(k).test(t)) return v;
  return given ? given.trim() : 'Diğer';
}

// Ürün için kalıcı anahtar: URL'deki ürün numarası (…-p-12345) ya da başlık özeti
export function productKey(item) {
  const m = (item.url || '').match(/-p-([A-Za-z0-9]+)/);
  if (m) return `${(item.source || 'x').slice(0, 2).toLowerCase()}:${m[1]}`;
  const s = normTitle(item.title).replace(/[^a-z0-9]/g, '');
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return 't:' + h.toString(36);
}

export function parseListing(item) {
  const t = normTitle(item.title);
  if (/ekran kart|işlemci|islemci|anakart|\bkutulu\b|\btray\b/.test(t) && !/laptop|notebook|bilgisayar|\bpc\b|macbook/.test(t)) return null;
  if (/\buyumlu\b/.test(t)) return null; // "… ile uyumlu adaptör/batarya" gibi aksesuarlar
  if (/çanta|canta|kılıf|kilif|sticker|adaptör|adaptor|şarj aleti|sarj aleti|klavye|soğutucu|sogutucu|stand\b|ekran koruyucu|batarya/.test(t) &&
      !/laptop|notebook|bilgisayar|macbook|\bpc\b/.test(t)) return null;
  const cpu = parseCpu(t);
  if (!cpu) return null;
  const screen = parseScreen(t);
  const type = detectType(t, screen, cpu);
  const gpu = parseGpu(t, type === 'laptop', cpu);
  const ssd = parseSsd(t);
  const ram = parseRam(t, ssd, gpu);
  if (!ram && !ssd) return null;
  return {
    ...item, key: item.key || productKey(item), cpu, gpu, ram, ssd, screen, hz: parseHz(t), type,
    brand: detectBrand(t, item.brand),
    refurb: /yenilenmiş|yenilenmis|refurb|teşhir|teshir|2\. el|ikinci el/.test(t),
  };
}
