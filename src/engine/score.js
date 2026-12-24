// Puanlama, filtreleme, öneri, karşılaştırma, darboğaz uyarıları ve tahmini FPS.
import { normTitle } from './parse.js';
import { GAMES } from '../data/benchmarks.js';

export const PURPOSES = {
  genel:   { label: 'Genel',         w: { cpu: 0.36, gpu: 0.34, ram: 0.18, ssd: 0.12 } },
  oyun:    { label: 'Oyun',          w: { cpu: 0.22, gpu: 0.60, ram: 0.10, ssd: 0.08 } },
  yazilim: { label: 'Yazılım',       w: { cpu: 0.45, gpu: 0.08, ram: 0.30, ssd: 0.17 } },
  video:   { label: 'Video/Tasarım', w: { cpu: 0.35, gpu: 0.35, ram: 0.20, ssd: 0.10 } },
  ofis:    { label: 'Ofis/Okul',     w: { cpu: 0.45, gpu: 0.05, ram: 0.30, ssd: 0.20 } },
};

function interp(table, x) {
  const ks = Object.keys(table).map(Number).sort((a, b) => a - b);
  if (x <= ks[0]) return table[ks[0]];
  for (let i = 1; i < ks.length; i++) if (x <= ks[i]) {
    const a = ks[i - 1], b = ks[i];
    return table[a] + (table[b] - table[a]) * (x - a) / (b - a);
  }
  return table[ks[ks.length - 1]];
}
export const ramScore = r => interp({ 4: 10, 8: 30, 12: 42, 16: 60, 24: 72, 32: 85, 48: 93, 64: 100 }, r || 8);
export const ssdScore = s => interp({ 128: 15, 256: 30, 512: 58, 1024: 82, 2048: 95, 4096: 100 }, s || 256);
export const gpuNorm = raw => raw * 1.33;

export function scoreListing(p, purpose) {
  const w = (PURPOSES[purpose] || PURPOSES.genel).w;
  const parts = { cpu: p.cpu.score, gpu: gpuNorm(p.gpu.raw), ram: ramScore(p.ram), ssd: ssdScore(p.ssd) };
  const perf = w.cpu * parts.cpu + w.gpu * parts.gpu + w.ram * parts.ram + w.ssd * parts.ssd;
  return { ...p, parts, perf, value: perf / (p.price / 1000) };
}

export function applyFilters(list, f) {
  return list.filter(p => {
    if (f.min && p.price < f.min) return false;
    if (f.max && p.price > f.max) return false;
    if (f.type && f.type !== 'hepsi' && p.type !== f.type) return false;
    if (f.minRam && (p.ram || 0) < f.minRam) return false;
    if (f.minSsd && (p.ssd || 0) < f.minSsd) return false;
    if (f.minGpu && p.gpu.raw < f.minGpu.raw * 0.97) return false;
    if (f.brands && f.brands.length && !f.brands.includes(p.brand)) return false;
    if (f.screen && f.screen !== 'hepsi') {
      if (p.type !== 'laptop' || !p.screen) return false;
      if (f.screen === 'kucuk' && p.screen > 14.5) return false;
      if (f.screen === 'orta' && (p.screen < 15 || p.screen > 16.2)) return false;
      if (f.screen === 'buyuk' && p.screen < 17) return false;
    }
    if (f.noRefurb && p.refurb) return false;
    if (f.purpose === 'oyun' && p.gpu.integrated) return false;
    return true;
  });
}

export function dedupe(list) {
  const seen = new Map();
  for (const p of list) {
    const k = normTitle(p.title).replace(/[^a-z0-9]/g, '').slice(0, 80) + '|' + Math.round(p.price);
    if (!seen.has(k)) seen.set(k, p);
  }
  return [...seen.values()];
}

export const SORTS = {
  puan: { label: 'Puan', fn: (a, b) => b.perf - a.perf },
  fp: { label: 'Fiyat/perf.', fn: (a, b) => b.value - a.value },
  ucuz: { label: 'En ucuz', fn: (a, b) => a.price - b.price },
  pahali: { label: 'En pahalı', fn: (a, b) => b.price - a.price },
};

// Üç öneri: en güçlü, fiyat/performans, dengeli
export function recommend(scored) {
  if (!scored.length) return { top: null, value: null, balanced: null };
  const byPerf = [...scored].sort((a, b) => b.perf - a.perf || a.price - b.price);
  const top = byPerf[0];
  const maxPerf = top.perf;
  // Pareto: daha ucuz VE daha güçlü bir alternatifi olmayanlar
  const pareto = scored.filter(p => !scored.some(q => q !== p && q.perf >= p.perf && q.price <= p.price && (q.perf > p.perf || q.price < p.price)));
  const cheaper = pareto.filter(p => p !== top && p.price < top.price);
  const pool = cheaper.filter(p => p.perf >= 0.7 * maxPerf);
  const value = [...(pool.length ? pool : cheaper)].sort((a, b) => b.value - a.value)[0] || null;
  const prices = scored.map(p => p.price);
  const pMin = Math.min(...prices), pMax = Math.max(...prices);
  const bs = p => 0.6 * (p.perf / maxPerf) + 0.4 * (pMax > pMin ? 1 - (p.price - pMin) / (pMax - pMin) : 1);
  let cand = cheaper.filter(p => p !== value);
  if (!cand.length) cand = scored.filter(p => p !== top && p !== value && p.price < top.price);
  const balanced = cand.sort((a, b) => bs(b) - bs(a))[0] || null;
  return { top, value, balanced };
}

export const fmtTL = n => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' TL';
export const fmtGb = g => !g ? '?' : g >= 1024 ? `${+(g / 1024).toFixed(1)} TB` : `${g} GB`;
export const shortName = p => {
  if (p.brand && p.brand !== 'Diğer') {
    const words = p.title.split(/\s+/);
    const i = Math.max(0, words.findIndex(w => w.toLowerCase().includes(p.brand.toLowerCase().split(' ')[0])));
    const s = words.slice(i, i + 3).join(' ');
    return s.length > 30 ? s.slice(0, 30) + '…' : s;
  }
  return `${p.cpu.name.replace(/^(Intel Core |AMD |Intel )/, '')} + ${p.gpu.name} PC`;
};

export function compareTwo(x, y) {
  const [a, b] = x.perf >= y.perf ? [x, y] : [y, x];
  const lines = [];
  const pd = (a.perf / b.perf - 1) * 100;
  const cmp = (name, sa, sb, na, nb) => {
    if (Math.abs(sa - sb) < 2) lines.push(`${name}: ${na} ≈ ${nb} (yakın)`);
    else if (sa > sb) lines.push(`${name}: ${na} > ${nb} (~%${Math.round((sa / sb - 1) * 100)} daha iyi)`);
    else lines.push(`${name}: ${nb} > ${na} (~%${Math.round((sb / sa - 1) * 100)} daha iyi)`);
  };
  cmp('İşlemci', a.cpu.score, b.cpu.score, a.cpu.name, b.cpu.name);
  cmp('Ekran kartı', a.gpu.raw, b.gpu.raw, a.gpu.name, b.gpu.name);
  if (a.ram !== b.ram) lines.push(`RAM: ${a.ram || '?'} GB vs ${b.ram || '?'} GB`);
  if (a.ssd !== b.ssd) lines.push(`SSD: ${fmtGb(a.ssd)} vs ${fmtGb(b.ssd)}`);
  const diff = a.price - b.price;
  let verdict;
  if (pd < 3) verdict = diff > 0 ? `Performansları neredeyse aynı; ucuz olanı (${shortName(b)}) almak mantıklı.` : `Performansları neredeyse aynı ve ${shortName(a)} zaten daha ucuz.`;
  else if (diff <= 0) verdict = `${shortName(a)} hem daha güçlü (~%${Math.round(pd)}) hem de ${fmtTL(-diff)} daha ucuz. Açık ara bu.`;
  else {
    const pctPrice = diff / b.price * 100;
    verdict = `${shortName(a)} ~%${Math.round(pd)} daha güçlü ama ${fmtTL(diff)} (%${Math.round(pctPrice)}) daha pahalı. ` +
      (pd >= pctPrice * 0.8 ? 'Fark parasına değer.' : pd >= pctPrice * 0.4 ? 'Bütçen yetiyorsa alınabilir ama ekonomik seçenek de gayet mantıklı.' : `Fiyat farkı performans farkına değmez; ${shortName(b)} daha ekonomik.`);
  }
  return { better: a, cheaper: b, lines, verdict };
}

export function whyText(kind, p, top) {
  if (kind === 'top') return 'Filtrelerine uyanlar içinde en yüksek performans.';
  if (!top) return '';
  const pd = Math.round((1 - p.perf / top.perf) * 100);
  const save = top.price - p.price;
  if (kind === 'value') return save > 0 ? `En güçlüden ${pd <= 20 ? 'sadece ' : ''}~%${pd} yavaş ama ${fmtTL(save)} daha ucuz.` : '';
  return save > 0 ? `Performans ve fiyatın ortası: ~%${pd} daha yavaş, ${fmtTL(save)} daha ucuz.` : 'Performans/fiyat dengesi iyi.';
}

// ---------- Darboğaz ve dikkat edilmesi gerekenler ----------
export function bottlenecks(p, purpose) {
  const out = [];
  const warn = text => out.push({ level: 'warn', text });
  const info = text => out.push({ level: 'info', text });
  const dedicated = !p.gpu.integrated;
  const weakMobileCpu = /^(u|g\d|y)$/.test(p.cpu.suf || '');
  if (dedicated && p.gpu.raw >= 20 && (weakMobileCpu || p.cpu.score < 50))
    warn(`Darboğaz: ${p.cpu.name} işlemcisi ${p.gpu.name} ekran kartını tam kullanamayabilir.`);
  if (purpose === 'oyun' && dedicated && p.cpu.score >= 80 && p.gpu.raw < 15)
    warn(`Ekran kartı (${p.gpu.name}) işlemciye göre zayıf; oyunlarda asıl sınır ekran kartı olur.`);
  if ((p.ram || 0) <= 8 && (dedicated || ['oyun', 'video', 'yazilim'].includes(purpose)))
    warn(`${p.ram || '?'} GB RAM bu kullanım için az kalabilir; 16 GB önerilir.`);
  if (p.gpu.tgp && p.gpu.tgp < 85 && p.gpu.raw >= 20)
    info(`Ekran kartı ${p.gpu.tgp}W ile sınırlı; aynı kartın yüksek watt'lı laptoplarından yavaş çalışır.`);
  if (p.gpu.tgp && p.gpu.tgp >= 120)
    info(`Ekran kartı ${p.gpu.tgp}W TGP ile tam güçte çalışıyor 👍`);
  if (p.type === 'laptop' && dedicated && p.gpu.raw >= 20 && p.hz && p.hz <= 60)
    info('60 Hz ekran, ekran kartının ürettiği yüksek FPS\'i gösteremez.');
  if (purpose === 'oyun' && (p.ssd || 0) <= 256)
    info('256 GB SSD birkaç güncel oyunla dolar.');
  if (p.cpu.low) warn('Giriş seviyesi işlemci; çoklu görevde yavaş kalır.');
  if ((p.cpu.vendor === 'intel' && p.cpu.gen && p.cpu.gen <= 10) || p.cpu.old)
    info('Eski nesil işlemci; benzer fiyata daha yeni nesil bulunabilir.');
  if (p.refurb) info('Yenilenmiş/teşhir ürün: garanti koşullarını kontrol et.');
  if (p.gpu.unknown) info(`${p.gpu.name} tabloda yok; puanı tahmini.`);
  return out;
}

// ---------- Tahmini FPS (1080p, yüksek ayar) ----------
export function fpsEstimate(p) {
  const softMin = (a, b) => Math.pow(Math.pow(a, -4) + Math.pow(b, -4), -1 / 4);
  return GAMES.map(g => {
    const fps = softMin(g.gpuK * p.gpu.raw, g.cpuK * p.cpu.score);
    const r = fps >= 100 ? Math.round(fps / 10) * 10 : Math.round(fps / 5) * 5;
    return { game: g.name, fps: Math.max(5, r), level: fps >= 60 ? 'good' : fps >= 30 ? 'ok' : 'bad' };
  });
}
