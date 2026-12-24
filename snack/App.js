// PC Önerici v2 — Expo Snack için tek dosya (scripts/bundle-snack.mjs ile üretildi; asıl kaynak src/ klasöründe).
// Snack'te gerekli paketler: @supabase/supabase-js, @react-native-async-storage/async-storage
// AYAR: aşağıdaki "src/config.js" bölümünde SUPABASE_URL ve SUPABASE_KEY değerlerini doldur.
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, AppState, Image, Linking, Platform, ScrollView, StatusBar, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

// ======================= src/config.js =======================
// ===== AYARLAR =====
// Supabase Dashboard → Project Settings → API (ya da "Connect") ekranından kopyala.
// Publishable key (sb_publishable_…) ya da eski "anon" key olabilir. Bu anahtar uygulamada durabilir;
// gizli (secret / service_role) anahtarı ASLA buraya yazma.
const SUPABASE_URL = 'https://PROJE-ID.supabase.co';
const SUPABASE_KEY = 'sb_publishable_BURAYA';

// Ücretsiz ve Premium planın farkları
const PLAN = {
  free: { pages: 1, sources: ['trendyol'], favorites: 3, priceHistory: false, fps: false, label: 'Ücretsiz' },
  premium: { pages: 3, sources: ['trendyol', 'hepsiburada'], favorites: 999, priceHistory: true, fps: true, label: 'Premium' },
};
const PREMIUM_PRICE_TEXT = 'aylık 4,99 $ (test ödemesi)';

// ======================= src/data/benchmarks.js =======================
// Benchmark tabloları. Değerler yaklaşık göreli puanlardır (UserBenchmark / PassMark /
// Tom's Hardware GPU sıralaması tarzı). Masaüstü RTX 4090 = 100.

const GPU_DESK = {
  rtx5090: 125, rtx5080: 88, rtx5070ti: 76, rtx5070: 62, rtx5060ti: 46, rtx5060: 39, rtx5050: 29,
  rtx4090: 100, rtx4080s: 80, rtx4080: 78, rtx4070tis: 70, rtx4070ti: 64, rtx4070s: 60, rtx4070: 52,
  rtx4060ti: 40, rtx4060: 33, rtx3090ti: 58, rtx3090: 54, rtx3080ti: 52, rtx3080: 48, rtx3070ti: 42,
  rtx3070: 39, rtx3060ti: 34, rtx3060: 27, rtx3050: 19, rtx2080ti: 38, rtx2080s: 33, rtx2080: 32,
  rtx2070s: 30, rtx2070: 27, rtx2060s: 25, rtx2060: 21, gtx1080ti: 28, gtx1080: 22, gtx1070: 19,
  gtx1660ti: 18, gtx1660s: 18, gtx1660: 16, gtx1650s: 14, gtx1650: 12, gtx1050ti: 8,
  rx9070xt: 74, rx9070: 66, rx9060xt: 42, rx7900xtx: 84, rx7900xt: 72, rx7900gre: 60, rx7800xt: 55,
  rx7700xt: 46, rx7600xt: 33, rx7600: 31, rx6950xt: 58, rx6900xt: 54, rx6800xt: 50, rx6800: 44,
  rx6750xt: 36, rx6700xt: 34, rx6650xt: 30, rx6600xt: 28, rx6600: 25, rx6500xt: 12, rx580: 13,
  arcb580: 33, arcb570: 28, arca770: 30, arca750: 27, arca580: 24, arca380: 11,
};

// Laptop GPU'ları (tipik ~100W TGP varsayımıyla)
const GPU_LAP = {
  rtx5090: 72, rtx5080: 60, rtx5070ti: 47, rtx5070: 38, rtx5060: 33, rtx5050: 25,
  rtx4090: 64, rtx4080: 54, rtx4070: 36, rtx4060: 30, rtx4050: 24,
  rtx3080ti: 40, rtx3080: 34, rtx3070ti: 30, rtx3070: 27, rtx3060: 22, rtx3050ti: 14, rtx3050: 13,
  rtx2080: 23, rtx2070: 19, rtx2060: 15, rtx2050: 9, gtx1660ti: 14, gtx1650ti: 11, gtx1650: 10,
  mx570: 7, mx550: 6, mx450: 5, mx350: 3, mx330: 3, mx250: 3,
  rx7900m: 44, rx7700s: 30, rx7600mxt: 28, rx7600m: 25, rx7600s: 24, rx6850mxt: 36, rx6800m: 32,
  rx6800s: 28, rx6700m: 26, rx6700s: 22, rx6650m: 24, rx6600m: 22, rx6600s: 19, rx6550m: 12,
  rx6500m: 11, rx5600m: 14, rx5500m: 10, arca770m: 24, arca730m: 18, arca550m: 15, arca370m: 9,
};

const IGPU = [
  [/radeon\s*890m/, 11, 'Radeon 890M'], [/radeon\s*880m/, 9.5, 'Radeon 880M'],
  [/radeon\s*780m/, 9, 'Radeon 780M'], [/radeon\s*760m/, 7, 'Radeon 760M'],
  [/radeon\s*680m/, 8, 'Radeon 680M'], [/radeon\s*660m/, 5, 'Radeon 660M'],
  [/arc\s*140v/, 10, 'Intel Arc 140V'], [/arc\s*130v/, 8.5, 'Intel Arc 130V'],
  [/iris\s*xe/, 4, 'Intel Iris Xe'], [/\buhd\b/, 2, 'Intel UHD'],
];

// İşlemci formülünün sabitleri
const INTEL_TIER = { 3: 38, 5: 55, 7: 68, 9: 80 };
const INTEL_GEN_ADJ = { 6: -24, 7: -20, 8: -15, 9: -12, 10: -8, 11: -5, 12: 0, 13: 4, 14: 6 };
const AMD_TIER = { 3: 38, 5: 55, 7: 68, 9: 80 };

// Tahmini FPS modeli (1080p, yüksek ayar, upscaling kapalı).
// fps ≈ yumuşak-min(gpu * G, cpu * C). Masaüstü RTX 4060 + güçlü işlemci ile kalibre edildi.
const GAMES = [
  { name: 'CS2', gpuK: 9.0, cpuK: 4.0 },
  { name: 'GTA V', gpuK: 4.2, cpuK: 2.25 },
  { name: 'Cyberpunk 2077', gpuK: 2.1, cpuK: 1.6 },
];

const BRANDS = [
  ['apple', 'Apple'], ['macbook', 'Apple'], ['lenovo', 'Lenovo'], ['asus', 'Asus'], ['msi', 'MSI'],
  ['hp', 'HP'], ['hewlett', 'HP'], ['dell', 'Dell'], ['acer', 'Acer'], ['monster', 'Monster'],
  ['casper', 'Casper'], ['excalibur', 'Casper'], ['huawei', 'Huawei'], ['samsung', 'Samsung'],
  ['microsoft', 'Microsoft'], ['gigabyte', 'Gigabyte'], ['razer', 'Razer'], ['xiaomi', 'Xiaomi'],
  ['lg', 'LG'], ['toshiba', 'Toshiba'], ['dynabook', 'Toshiba'], ['game garaj', 'Game Garaj'],
];

// ======================= src/data/demo.js =======================
// İnternet/engel durumunda sunum için ÖRNEK veri. Gerçek ilan değildir, fiyatlar temsilidir.
const DEMO_LISTINGS = [
  ['Lenovo LOQ 15IRX9 Intel Core i5-13450HX 16GB 512GB SSD RTX 4050 6GB 15.6" 144Hz Laptop', 42999],
  ['Asus TUF Gaming F15 Intel Core i7-13620H 16GB 1TB SSD RTX 4060 8GB 140W 15.6" 144Hz Laptop', 58999],
  ['MSI Katana 15 Intel Core i7-13620H 16GB 1TB SSD RTX 4070 8GB 15.6" 144Hz Laptop', 69999],
  ['Casper Excalibur G870 Intel Core i7-12700H 16GB 500GB SSD RTX 4060 15.6" 144Hz Laptop', 52999],
  ['HP Victus 16 AMD Ryzen 7 7840HS 16GB 512GB SSD RTX 4060 16.1" 165Hz Laptop', 56999],
  ['Monster Abra A5 V20.1 Intel Core i5-12500H 16GB 500GB SSD RTX 4050 15.6" 144Hz Laptop', 39999],
  ['Acer Nitro V15 Intel Core i5-13420H 16GB 512GB SSD RTX 3050 6GB 15.6" 144Hz Laptop', 33999],
  ['Lenovo IdeaPad Slim 3 Intel Core i5-1235U 8GB 512GB SSD 15.6" FHD Laptop', 19999],
  ['Asus Vivobook 15 AMD Ryzen 5 7520U 8GB 512GB SSD 15.6" Laptop', 15999],
  ['HP 15 Intel Core i5-11400H 16GB 512GB SSD GTX 1650 4GB 15.6" 60Hz Laptop', 25999],
  ['Apple MacBook Air M2 8GB 256GB SSD 13.6" Laptop', 37999],
  ['Apple MacBook Air M3 16GB 512GB SSD 13.6" Laptop', 52999],
  ['Lenovo Legion Pro 5 AMD Ryzen 7 7745HX 32GB 1TB SSD RTX 4070 16" 240Hz Laptop', 84999],
  ['Asus ROG Strix G16 Intel Core i9-14900HX 32GB 1TB SSD RTX 4080 16" 240Hz Laptop', 119999],
  ['Dell Inspiron 15 Intel Core Ultra 7 155H 16GB 1TB SSD 15.6" Laptop', 41999],
  ['Acer Aspire 7 Intel Core i5-1335U 8GB 512GB SSD RTX 2050 15.6" Laptop', 27999],
  ['Gaming Masaüstü Bilgisayar AMD Ryzen 7 7700 32GB DDR5 1TB SSD RTX 4060 Ti 8GB', 54999],
  ['Oyun Bilgisayarı Masaüstü Intel Core i5-12400F 16GB 512GB SSD RTX 3060 12GB', 32999],
  ['Masaüstü Bilgisayar Intel Core i5-11400 16GB 512GB SSD RTX 3050 8GB', 27999],
  ['Gaming PC AMD Ryzen 5 7600 32GB 1TB SSD RX 7800 XT 16GB', 49999],
  ['Masaüstü Bilgisayar Intel Core i7-14700F 32GB 2TB SSD RTX 4070 Super 12GB', 79999],
  ['Mini PC Intel N100 8GB 256GB SSD Masaüstü Bilgisayar', 7999],
].map(([title, price], i) => ({ title, price, brand: '', url: '', image: '', source: 'Örnek', key: 'demo:' + i }));

// ======================= src/engine/parse.js =======================
// İlan başlığından donanım özelliklerini çıkaran ayrıştırıcı (parser).

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function normTitle(s) {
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

function parseCpu(title) {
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
function gpuLookup(key, laptop) {
  if (laptop) return GPU_LAP[key] ?? (GPU_DESK[key] != null ? GPU_DESK[key] * 0.72 : null);
  return GPU_DESK[key] ?? (GPU_LAP[key] != null ? GPU_LAP[key] / 0.72 : null);
}

function inferIgpu(cpu) {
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
function parseTgp(t, gpu) {
  if (!gpu || gpu.integrated || gpu.idx == null) return null;
  let m = t.match(/tgp\s*[:\-]?\s*(\d{2,3})\s*w/) || t.match(/(\d{2,3})\s*w\s*tgp/);
  if (!m) {
    const after = t.slice(gpu.idx + gpu.len, gpu.idx + gpu.len + 28);
    m = after.match(/(\d{2,3})\s*w(?:att)?\b(?!\s*(adapt|şarj|sarj|güç|guc|charger))/);
  }
  const v = m ? +m[1] : null;
  return v >= 35 && v <= 175 ? v : null;
}

function parseGpu(title, laptop, cpu) {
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
function parseSsd(t) {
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
function parseRam(t, ssd, gpu) {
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
function parseScreen(t) {
  let m = t.match(/(\d{2}(?:[.,]\d{1,2})?)\s*(?:"|''|inç|inc\b|inch|in\b|’’)/);
  let v = m ? parseFloat(m[1].replace(',', '.')) : null;
  if (!(v >= 10 && v <= 19)) {
    m = t.match(/(?:^|[^\d.,])(13[.,][346]|14[.,][05]|15[.,][36]|16[.,][01]|17[.,]3|18[.,]0)(?![\d])/);
    v = m ? parseFloat(m[1].replace(',', '.')) : null;
  }
  return v;
}
function parseHz(t) {
  const m = t.match(/(\d{2,3})\s*hz/);
  const v = m ? +m[1] : null;
  return v >= 60 && v <= 540 ? v : null;
}
function detectType(t, screen, cpu) {
  if (/laptop|notebook|dizüstü|dizustu|macbook|ultrabook/.test(t)) return 'laptop';
  if (/masaüstü|masaustu|desktop|kasa\b|tower|mini pc|all in one|\baio\b|imac|mac mini|gaming pc|oyun pc|\bpc\b/.test(t)) return 'desktop';
  if (screen) return 'laptop';
  return cpu && cpu.desktop ? 'desktop' : 'laptop';
}
const wordRe = k => new RegExp(`(^|[^a-z0-9])${k}([^a-z0-9]|$)`);
function detectBrand(t, given) {
  if (given) {
    const g = normTitle(given);
    for (const [k, v] of BRANDS) if (wordRe(k).test(g)) return v;
  }
  for (const [k, v] of BRANDS) if (wordRe(k).test(t)) return v;
  return given ? given.trim() : 'Diğer';
}

// Ürün için kalıcı anahtar: URL'deki ürün numarası (…-p-12345) ya da başlık özeti
function productKey(item) {
  const m = (item.url || '').match(/-p-([A-Za-z0-9]+)/);
  if (m) return `${(item.source || 'x').slice(0, 2).toLowerCase()}:${m[1]}`;
  const s = normTitle(item.title).replace(/[^a-z0-9]/g, '');
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return 't:' + h.toString(36);
}

function parseListing(item) {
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

// ======================= src/engine/score.js =======================
// Puanlama, filtreleme, öneri, karşılaştırma, darboğaz uyarıları ve tahmini FPS.

const PURPOSES = {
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
const ramScore = r => interp({ 4: 10, 8: 30, 12: 42, 16: 60, 24: 72, 32: 85, 48: 93, 64: 100 }, r || 8);
const ssdScore = s => interp({ 128: 15, 256: 30, 512: 58, 1024: 82, 2048: 95, 4096: 100 }, s || 256);
const gpuNorm = raw => raw * 1.33;

function scoreListing(p, purpose) {
  const w = (PURPOSES[purpose] || PURPOSES.genel).w;
  const parts = { cpu: p.cpu.score, gpu: gpuNorm(p.gpu.raw), ram: ramScore(p.ram), ssd: ssdScore(p.ssd) };
  const perf = w.cpu * parts.cpu + w.gpu * parts.gpu + w.ram * parts.ram + w.ssd * parts.ssd;
  return { ...p, parts, perf, value: perf / (p.price / 1000) };
}

function applyFilters(list, f) {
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

function dedupe(list) {
  const seen = new Map();
  for (const p of list) {
    const k = normTitle(p.title).replace(/[^a-z0-9]/g, '').slice(0, 80) + '|' + Math.round(p.price);
    if (!seen.has(k)) seen.set(k, p);
  }
  return [...seen.values()];
}

const SORTS = {
  puan: { label: 'Puan', fn: (a, b) => b.perf - a.perf },
  fp: { label: 'Fiyat/perf.', fn: (a, b) => b.value - a.value },
  ucuz: { label: 'En ucuz', fn: (a, b) => a.price - b.price },
  pahali: { label: 'En pahalı', fn: (a, b) => b.price - a.price },
};

// Üç öneri: en güçlü, fiyat/performans, dengeli
function recommend(scored) {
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

const fmtTL = n => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' TL';
const fmtGb = g => !g ? '?' : g >= 1024 ? `${+(g / 1024).toFixed(1)} TB` : `${g} GB`;
const shortName = p => {
  if (p.brand && p.brand !== 'Diğer') {
    const words = p.title.split(/\s+/);
    const i = Math.max(0, words.findIndex(w => w.toLowerCase().includes(p.brand.toLowerCase().split(' ')[0])));
    const s = words.slice(i, i + 3).join(' ');
    return s.length > 30 ? s.slice(0, 30) + '…' : s;
  }
  return `${p.cpu.name.replace(/^(Intel Core |AMD |Intel )/, '')} + ${p.gpu.name} PC`;
};

function compareTwo(x, y) {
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

function whyText(kind, p, top) {
  if (kind === 'top') return 'Filtrelerine uyanlar içinde en yüksek performans.';
  if (!top) return '';
  const pd = Math.round((1 - p.perf / top.perf) * 100);
  const save = top.price - p.price;
  if (kind === 'value') return save > 0 ? `En güçlüden ${pd <= 20 ? 'sadece ' : ''}~%${pd} yavaş ama ${fmtTL(save)} daha ucuz.` : '';
  return save > 0 ? `Performans ve fiyatın ortası: ~%${pd} daha yavaş, ${fmtTL(save)} daha ucuz.` : 'Performans/fiyat dengesi iyi.';
}

// ---------- Darboğaz ve dikkat edilmesi gerekenler ----------
function bottlenecks(p, purpose) {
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
function fpsEstimate(p) {
  const softMin = (a, b) => Math.pow(Math.pow(a, -4) + Math.pow(b, -4), -1 / 4);
  return GAMES.map(g => {
    const fps = softMin(g.gpuK * p.gpu.raw, g.cpuK * p.cpu.score);
    const r = fps >= 100 ? Math.round(fps / 10) * 10 : Math.round(fps / 5) * 5;
    return { game: g.name, fps: Math.max(5, r), level: fps >= 60 ? 'good' : fps >= 30 ? 'ok' : 'bad' };
  });
}

// ======================= src/engine/nlsearch.js =======================
// Doğal dille arama: "50 bine oyun laptopu, en az 16 GB RAM" → filtreler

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

function parseQuery(text) {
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

// ======================= src/services/scraper.js =======================
// Canlı veri: Trendyol + Hepsiburada. Telefondan doğrudan istek atar (tarayıcı CORS kısıtı yok).
const UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';

// PC sürümünde istekler yerel sunucu (server.js) üzerinden gider: setFetcher ile değiştirilir.
let customFetch = null;
function setFetcher(fn) { customFetch = fn; }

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

function parseTrPrice(v) {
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
function normalizeImage(img, source) {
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

function extractProducts(text, base, source) {
  const out = [], budget = { n: 300000 };
  const trimmed = text.trim();
  if (/^[\[{]/.test(trimmed)) { try { walk(JSON.parse(trimmed), out, base, source, 0, budget); } catch (e) {} }
  if (!out.length) for (const b of jsonBlobs(text)) walk(b, out, base, source, 0, budget);
  return out;
}

const SOURCES = {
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

function buildQueries(f) {
  const brandPrefix = f.brands && f.brands.length === 1 ? f.brands[0].toLowerCase() + ' ' : '';
  const qs = [];
  if (f.type !== 'desktop') qs.push(brandPrefix + 'laptop');
  if (f.type !== 'laptop') qs.push(brandPrefix + 'masaüstü bilgisayar');
  if (f.purpose === 'oyun') qs.push(brandPrefix + (f.type === 'desktop' ? 'oyun bilgisayarı rtx' : 'oyun laptop rtx'));
  if (f.minGpu) qs.push(brandPrefix + f.minGpu.name.toLowerCase() + (f.type === 'desktop' ? ' bilgisayar' : ' laptop'));
  return qs;
}

// opts: { pages, sources:{trendyol,hepsiburada} }
async function scrapeAll(f, opts, onStatus) {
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

// ======================= src/services/search.js =======================
// Arama akışı: veri çek → ayrıştır → puanla → filtrele → öner

function toEngineFilters(f) {
  return {
    min: +f.min || 0, max: +f.max || 0, type: f.type, purpose: f.purpose, minRam: f.minRam, minSsd: f.minSsd,
    brands: f.brands, screen: f.screen, noRefurb: f.noRefurb, minGpu: f.minGpu,
  };
}

async function runSearch(uiFilters, { plan, useDemo, onStatus }) {
  const f = toEngineFilters(uiFilters);
  const sources = { trendyol: plan.sources.includes('trendyol'), hepsiburada: plan.sources.includes('hepsiburada') && uiFilters.hepsiburada };
  let raw = [], status = {}, demo = !!useDemo;
  if (!useDemo) {
    try {
      const r = await scrapeAll(f, { pages: plan.pages, sources }, onStatus);
      raw = r.items; status = r.status;
    } catch (e) { status = { hata: { label: 'Bağlantı', count: 0, errors: [String(e && e.message || e)] } }; }
  }
  let parsed = dedupe(raw.map(parseListing).filter(Boolean));
  if (!parsed.length) { demo = true; parsed = DEMO_LISTINGS.map(parseListing).filter(Boolean); }
  const list = applyFilters(parsed.map(p => scoreListing(p, f.purpose)), f).sort((a, b) => b.perf - a.perf);
  return { rec: recommend(list), list, status, demo, manualDemo: !!useDemo, parsed: parsed.length, purpose: f.purpose };
}

// ======================= src/services/backend-core.js =======================
// Supabase işlemleri (platformdan bağımsız): giriş, 2FA, abonelik, bildirim, favori, fiyat geçmişi, geri bildirim.
// İstemci, platforma özel dosyada (mobil: backend.js, PC: web/app.js) oluşturulup initBackend ile verilir.
let supabase = null;
function initBackend(client) { supabase = client; }
function onAuthChange(cb) {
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
function trError(msg) {
  for (const [re, tr] of TR_ERRORS) if (re.test(msg || '')) return tr;
  return msg || 'Bilinmeyen hata';
}
const must = ({ data, error }) => {
  if (error) throw new Error(trError(error.message));
  return data;
};

// ---------- Giriş / kayıt ----------
async function signUp(email, password) {
  const data = must(await supabase.auth.signUp({ email: email.trim(), password }));
  return { needsConfirm: !data.session };
}
async function signIn(email, password) {
  must(await supabase.auth.signInWithPassword({ email: email.trim(), password }));
}
async function signOut() {
  await supabase.auth.signOut();
}

// Uygulamanın hangi ekranı göstereceğini belirler
async function getAuthState() {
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
async function enrollTotp() {
  const factors = must(await supabase.auth.mfa.listFactors());
  for (const f of factors.all || []) {
    if (f.status === 'unverified') await supabase.auth.mfa.unenroll({ factorId: f.id });
  }
  const data = must(await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'PC Önerici ' + Date.now(), issuer: 'PC Önerici' }));
  return { factorId: data.id, secret: data.totp.secret, uri: data.totp.uri, qr: data.totp.qr_code };
}
async function verifyTotp(factorId, code) {
  must(await supabase.auth.mfa.challengeAndVerify({ factorId, code: code.trim() }));
}
async function verifyLogin(code) {
  const factors = must(await supabase.auth.mfa.listFactors());
  const f = (factors.totp || []).find(x => x.status === 'verified');
  if (!f) throw new Error('Kayıtlı doğrulayıcı bulunamadı.');
  await verifyTotp(f.id, code);
}

// ---------- Abonelik (Polar) ----------
async function getSubscription(userId) {
  return must(await supabase.from('subscriptions').select('*').eq('user_id', userId).maybeSingle());
}
function isPremium(sub, now = new Date()) {
  if (!sub) return false;
  if (sub.status === 'active' || sub.status === 'trialing') return true;
  return sub.status === 'canceled' && !!sub.current_period_end && new Date(sub.current_period_end) > now;
}
async function startCheckout() {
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
function subscribeUser(userId, { onSubscription, onNotification }) {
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
async function listNotifications() {
  return must(await supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(30));
}
async function markAllRead(userId) {
  await supabase.from('notifications').update({ read: true }).eq('user_id', userId).eq('read', false);
}

// ---------- Favoriler ----------
const slim = p => ({ title: p.title, price: p.price, url: p.url || '', image: p.image || '', source: p.source, key: p.key, brand: p.brand });
async function listFavorites() {
  return must(await supabase.from('favorites').select('product_key, item, created_at').order('created_at', { ascending: false }));
}
async function addFavorite(p) {
  must(await supabase.from('favorites').insert({ product_key: p.key, item: slim(p) }));
}
async function removeFavorite(key) {
  must(await supabase.from('favorites').delete().eq('product_key', key));
}

// ---------- Fiyat geçmişi ----------
async function recordPrices(list) {
  const seen = new Set();
  const rows = list.filter(p => p.source !== 'Örnek' && p.key && !seen.has(p.key) && seen.add(p.key)).slice(0, 80)
    .map(p => ({ product_key: p.key, price: Math.round(p.price), title: p.title.slice(0, 200), source: p.source, url: p.url || null }));
  if (!rows.length) return;
  await supabase.from('price_history').upsert(rows, { onConflict: 'product_key,seen_on', ignoreDuplicates: true });
}
async function getPriceHistory(keys) {
  if (!keys.length) return {};
  const since = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
  const rows = must(await supabase.from('price_history').select('product_key, seen_on, price')
    .in('product_key', keys.slice(0, 40)).gte('seen_on', since).order('seen_on'));
  const map = {};
  for (const r of rows) (map[r.product_key] = map[r.product_key] || []).push({ day: r.seen_on, price: +r.price });
  return map;
}
// Geçmişe göre fiyat eğilimi
function priceTrend(points, current) {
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
async function sendFeedback(p, correct) {
  must(await supabase.from('parse_feedback').insert({
    title: p.title, correct,
    parsed: { cpu: p.cpu.name, gpu: p.gpu.name, ram: p.ram, ssd: p.ssd, type: p.type },
  }));
}
async function feedbackStats() {
  const rows = must(await supabase.from('parse_feedback').select('correct'));
  return { n: rows.length, ok: rows.filter(r => r.correct).length };
}

// ======================= src/services/backend.js =======================
// Mobil (Expo) için Supabase istemcisi. Asıl işlemler backend-core.js'te.

const backendConfigured = !/PROJE-ID|BURAYA/.test(SUPABASE_URL + SUPABASE_KEY);

if (backendConfigured) {
  const client = createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { storage: AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
  });
  initBackend(client);
  AppState.addEventListener('change', s => (s === 'active' ? client.auth.startAutoRefresh() : client.auth.stopAutoRefresh()));
}

// ======================= src/ui/components.js =======================
// Ortak arayüz bileşenleri

const C = {
  bg: '#0f1220', card: '#1a1f35', card2: '#222842', text: '#eef0f8', dim: '#9aa3c0', acc: '#f27a1a',
  good: '#33c48d', warn: '#f2b84b', bad: '#ef5b5b', line: '#2c3352', blue: '#7c8cff', gold: '#f5c542',
};

const openUrl = url => { if (url && /^https:\/\//.test(url)) Linking.openURL(url).catch(() => {}); };

function Btn({ title, onPress, kind, loading, disabled, small }) {
  const k = kind || 'primary';
  return (
    <TouchableOpacity disabled={disabled || loading} onPress={onPress}
      style={[ui.btn, ui['btn_' + k], small && ui.btnSmall, (disabled || loading) && { opacity: 0.55 }]}>
      {loading ? <ActivityIndicator color="#fff" /> : <Text style={[ui.btnTxt, k === 'ghost' && { color: C.dim }, small && { fontSize: 14 }]}>{title}</Text>}
    </TouchableOpacity>
  );
}
function Field(props) {
  return <TextInput placeholderTextColor={C.dim} autoCapitalize="none" {...props} style={[ui.input, props.style]} />;
}
function Chip({ label, active, onPress, locked }) {
  return (
    <TouchableOpacity onPress={onPress} style={[ui.chip, active && ui.chipOn]}>
      <Text style={[ui.chipTxt, active && ui.chipTxtOn]}>{locked ? '🔒 ' : ''}{label}</Text>
    </TouchableOpacity>
  );
}
function ChipRow({ title, options, value, onChange, multi }) {
  const isOn = v => (multi ? value.includes(v) : value === v);
  const press = v => (!multi ? onChange(v) : onChange(value.includes(v) ? value.filter(x => x !== v) : [...value, v]));
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={ui.label}>{title}</Text>
      <View style={ui.chipWrap}>
        {multi && <Chip label="Hepsi" active={!value.length} onPress={() => onChange([])} />}
        {options.map(([v, l]) => <Chip key={String(v)} label={l} active={isOn(v)} onPress={() => press(v)} />)}
      </View>
    </View>
  );
}
function Badge({ text, color }) {
  return <Text style={[ui.badge, { borderColor: color || C.line, color: color || C.dim }]}>{text}</Text>;
}

// Üstten kayan bildirim (ödeme alındı vb.)
function Toast({ toast, onHide }) {
  const y = useRef(new Animated.Value(-160)).current;
  useEffect(() => {
    if (!toast) return undefined;
    Animated.spring(y, { toValue: 0, useNativeDriver: true }).start();
    const t = setTimeout(() => Animated.timing(y, { toValue: -160, duration: 250, useNativeDriver: true }).start(onHide), 6000);
    return () => clearTimeout(t);
  }, [toast]);
  if (!toast) return null;
  const color = { payment: C.good, success: C.good, warn: C.warn, error: C.bad }[toast.kind] || C.blue;
  return (
    <Animated.View style={[ui.toast, { borderColor: color, transform: [{ translateY: y }] }]}>
      <TouchableOpacity onPress={onHide}>
        <Text style={[ui.toastTitle, { color }]}>{toast.kind === 'payment' ? '💳 ' : '🔔 '}{toast.title}</Text>
        {toast.body ? <Text style={ui.toastBody}>{toast.body}</Text> : null}
      </TouchableOpacity>
    </Animated.View>
  );
}

function Thumb({ uri }) {
  if (!uri) return <View style={[ui.thumb, ui.thumbEmpty]}><Text style={{ fontSize: 26 }}>💻</Text></View>;
  return <Image source={{ uri }} style={ui.thumb} resizeMode="contain" />;
}

function SpecLine({ p }) {
  return (
    <Text style={ui.spec}>
      {p.cpu.name} [{p.cpu.score}] · {p.gpu.name} [{Math.round(p.gpu.raw)}]{p.gpu.tgp ? ` ${p.gpu.tgp}W` : ''}{'\n'}
      {p.ram || '?'} GB RAM · {fmtGb(p.ssd)} SSD{p.screen ? ` · ${p.screen}"` : ''}{p.hz ? ` ${p.hz}Hz` : ''} · {p.type === 'laptop' ? 'Laptop' : 'Masaüstü'}
      {p.rating ? ` · ★ ${p.rating.toFixed(1)}${p.reviews ? ` (${p.reviews})` : ''}` : ''}
    </Text>
  );
}
function WarnList({ items }) {
  if (!items.length) return null;
  return (
    <View style={{ marginTop: 8 }}>
      {items.map((w, i) => (
        <Text key={i} style={[ui.warn, { color: w.level === 'warn' ? C.warn : C.dim }]}>{w.level === 'warn' ? '⚠️ ' : 'ℹ️ '}{w.text}</Text>
      ))}
    </View>
  );
}
function FpsRow({ p, locked, onUpgrade }) {
  if (locked) {
    return (
      <TouchableOpacity onPress={onUpgrade} style={ui.fpsLocked}>
        <Text style={ui.dimSmall}>🔒 Tahmini oyun FPS'i Premium'da</Text>
      </TouchableOpacity>
    );
  }
  const col = { good: C.good, ok: C.warn, bad: C.bad };
  return (
    <View style={ui.fpsRow}>
      {fpsEstimate(p).map(g => (
        <View key={g.game} style={ui.fpsBox}>
          <Text style={[ui.fpsNum, { color: col[g.level] }]}>~{g.fps}</Text>
          <Text style={ui.fpsGame} numberOfLines={1}>{g.game}</Text>
        </View>
      ))}
    </View>
  );
}
function TrendLine({ trend }) {
  if (!trend) return null;
  if (trend.firstSeen) return <Text style={ui.dimSmall}>📈 Fiyat takibi bugün başladı</Text>;
  const { diff, days, isLowest } = trend;
  const txt = Math.abs(diff) < 1 ? `Son ${days} günde fiyat değişmedi`
    : diff < 0 ? `Son ${days} günde ${fmtTL(-diff)} düştü` : `Son ${days} günde ${fmtTL(diff)} arttı`;
  return <Text style={[ui.dimSmall, { color: diff < 0 ? C.good : diff > 0 ? C.bad : C.dim }]}>📈 {txt}{isLowest && days > 1 ? ' · en düşük fiyat!' : ''}</Text>;
}

const PICK_META = {
  top: { icon: '🏆', title: 'En Güçlü', color: C.blue },
  value: { icon: '💰', title: 'Fiyat / Performans', color: C.good },
  balanced: { icon: '⚖️', title: 'Dengeli Seçim', color: C.warn },
};
function ProductCard({ kind, p, top, maxPerf, purpose, premium, fav, onFav, trend, onUpgrade }) {
  const meta = PICK_META[kind];
  return (
    <View style={[ui.pick, { borderColor: meta.color }]}>
      <View style={ui.rowBetween}>
        <Text style={[ui.pickTitle, { color: meta.color }]}>{meta.icon} {meta.title}</Text>
        <View style={ui.row}>
          {onFav && <TouchableOpacity onPress={onFav} style={{ paddingHorizontal: 8 }}><Text style={{ fontSize: 20 }}>{fav ? '❤️' : '🤍'}</Text></TouchableOpacity>}
          <Text style={ui.score}>{Math.round(p.perf / maxPerf * 100)}/100</Text>
        </View>
      </View>
      <TouchableOpacity activeOpacity={0.8} onPress={() => openUrl(p.url)} style={[ui.row, { marginTop: 8 }]}>
        <Thumb uri={p.image} />
        <View style={{ flex: 1, marginLeft: 10 }}>
          <Text style={ui.name} numberOfLines={3}>{p.title}</Text>
          <Text style={ui.price}>{fmtTL(p.price)} <Text style={ui.src}>· {p.source}</Text></Text>
        </View>
      </TouchableOpacity>
      {premium ? <TrendLine trend={trend} /> : null}
      <Text style={ui.why}>{whyText(kind, p, top)}</Text>
      <SpecLine p={p} />
      <WarnList items={bottlenecks(p, purpose)} />
      {!p.gpu.integrated || purpose === 'oyun' ? <FpsRow p={p} locked={!premium} onUpgrade={onUpgrade} /> : null}
      {p.url ? <TouchableOpacity onPress={() => openUrl(p.url)}><Text style={ui.link}>Ürüne git ›</Text></TouchableOpacity> : null}
    </View>
  );
}

function ComparePanel({ a, b, title }) {
  const c = compareTwo(a, b);
  return (
    <View style={ui.cmp}>
      <Text style={ui.cmpTitle}>{title}</Text>
      {c.lines.map((l, i) => <Text key={i} style={ui.cmpLine}>• {l}</Text>)}
      <Text style={ui.verdict}>{c.verdict}</Text>
    </View>
  );
}

const ui = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  h1: { color: C.text, fontSize: 26, fontWeight: '800', marginBottom: 6 },
  h2: { color: C.text, fontSize: 17, fontWeight: '700', marginBottom: 6 },
  label: { color: C.text, fontSize: 14, fontWeight: '600', marginBottom: 6 },
  dim: { color: C.dim, fontSize: 13, lineHeight: 19, marginBottom: 4 },
  dimSmall: { color: C.dim, fontSize: 12, marginTop: 6 },
  btn: { borderRadius: 12, padding: 14, alignItems: 'center', marginTop: 12 },
  btnSmall: { padding: 9, marginTop: 8 },
  btn_primary: { backgroundColor: C.acc },
  btn_gold: { backgroundColor: '#b8860b' },
  btn_ghost: { borderWidth: 1, borderColor: C.line },
  btn_danger: { backgroundColor: '#7a2b2b' },
  btnTxt: { color: '#fff', fontSize: 16, fontWeight: '800' },
  input: { backgroundColor: C.card, color: C.text, borderRadius: 10, padding: 12, fontSize: 16, borderWidth: 1, borderColor: C.line, marginBottom: 10 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap' },
  chip: { paddingVertical: 7, paddingHorizontal: 12, borderRadius: 18, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, marginRight: 8, marginBottom: 8 },
  chipOn: { backgroundColor: C.acc, borderColor: C.acc },
  chipTxt: { color: C.dim, fontSize: 13 },
  chipTxtOn: { color: '#fff', fontWeight: '700' },
  badge: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 7, paddingVertical: 2, fontSize: 12, fontWeight: '700', overflow: 'hidden' },
  toast: { position: 'absolute', top: 44, left: 12, right: 12, zIndex: 99, elevation: 12, backgroundColor: '#151a2e', borderWidth: 1.5, borderRadius: 14, padding: 14 },
  toastTitle: { fontSize: 16, fontWeight: '800' },
  toastBody: { color: C.text, fontSize: 14, marginTop: 4, lineHeight: 20 },
  thumb: { width: 76, height: 76, borderRadius: 10, backgroundColor: '#fff' },
  thumbEmpty: { backgroundColor: C.card2, alignItems: 'center', justifyContent: 'center' },
  spec: { color: C.dim, fontSize: 12, marginTop: 6, lineHeight: 17 },
  warn: { fontSize: 12.5, lineHeight: 18, marginTop: 2 },
  fpsRow: { flexDirection: 'row', marginTop: 10 },
  fpsBox: { flex: 1, backgroundColor: C.card2, borderRadius: 8, padding: 6, marginRight: 6, alignItems: 'center' },
  fpsNum: { fontSize: 17, fontWeight: '800' },
  fpsGame: { color: C.dim, fontSize: 11 },
  fpsLocked: { marginTop: 8, padding: 8, borderRadius: 8, borderWidth: 1, borderColor: C.line, borderStyle: 'dashed', alignItems: 'center' },
  pick: { backgroundColor: C.card, borderRadius: 14, padding: 14, marginTop: 14, borderWidth: 1.5 },
  pickTitle: { fontSize: 16, fontWeight: '800' },
  score: { color: C.text, fontWeight: '800', backgroundColor: C.card2, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, overflow: 'hidden' },
  name: { color: C.text, fontSize: 14.5, fontWeight: '600', lineHeight: 20 },
  price: { color: C.acc, fontSize: 19, fontWeight: '800', marginTop: 4 },
  src: { color: C.dim, fontSize: 12, fontWeight: '400' },
  why: { color: C.text, fontSize: 13, marginTop: 6, lineHeight: 19 },
  link: { color: C.acc, marginTop: 10, fontWeight: '700' },
  cmp: { backgroundColor: C.card2, borderRadius: 12, padding: 12, marginTop: 14 },
  cmpTitle: { color: C.text, fontWeight: '800', marginBottom: 6 },
  cmpLine: { color: C.dim, fontSize: 13, lineHeight: 19 },
  verdict: { color: C.good, fontSize: 14, fontWeight: '700', marginTop: 8, lineHeight: 20 },
  card: { backgroundColor: C.card, borderRadius: 14, padding: 14, marginTop: 12, borderWidth: 1, borderColor: C.line },
  banner: { backgroundColor: '#3a2e12', borderRadius: 10, padding: 10, marginVertical: 8, borderWidth: 1, borderColor: C.warn },
  bannerTxt: { color: C.warn, fontSize: 13, lineHeight: 18 },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  err: { color: C.bad, fontSize: 14, marginTop: 8, lineHeight: 20 },
  ok: { color: C.good, fontSize: 14, marginTop: 8, lineHeight: 20 },
});

// ======================= src/ui/AuthScreens.js =======================
// Giriş, kayıt ve iki adımlı doğrulama (2FA) ekranları

function AuthScreen({ onGuest }) {
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  async function submit() {
    setMsg(null);
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setMsg({ err: 'Geçerli bir e-posta gir.' });
    if (pw.length < 6) return setMsg({ err: 'Şifre en az 6 karakter olmalı.' });
    setBusy(true);
    try {
      if (mode === 'login') await signIn(email, pw);
      else {
        const r = await signUp(email, pw);
        if (r.needsConfirm) setMsg({ ok: 'Kayıt tamam! E-postana gelen doğrulama bağlantısına tıkla, sonra giriş yap.' });
      }
    } catch (e) { setMsg({ err: e.message }); }
    setBusy(false);
  }

  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 30 }} keyboardShouldPersistTaps="handled">
      <Text style={[ui.h1, { fontSize: 30 }]}>💻 PC Önerici</Text>
      <Text style={ui.dim}>Trendyol ve Hepsiburada'daki bilgisayarları puanlar, bütçene göre en mantıklı 3 tanesini önerir.</Text>
      <View style={[ui.row, { marginTop: 22, marginBottom: 14 }]}>
        {[['login', 'Giriş yap'], ['signup', 'Kayıt ol']].map(([k, l]) => (
          <TouchableOpacity key={k} onPress={() => { setMode(k); setMsg(null); }} style={{ marginRight: 18 }}>
            <Text style={[ui.h2, { color: mode === k ? C.acc : C.dim }]}>{l}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <Field placeholder="E-posta" keyboardType="email-address" value={email} onChangeText={setEmail} autoComplete="email" />
      <Field placeholder="Şifre (en az 6 karakter)" secureTextEntry value={pw} onChangeText={setPw} />
      <Btn title={mode === 'login' ? 'Giriş yap' : 'Hesap oluştur'} onPress={submit} loading={busy} />
      {msg && msg.err ? <Text style={ui.err}>{msg.err}</Text> : null}
      {msg && msg.ok ? <Text style={ui.ok}>{msg.ok}</Text> : null}
      <Text style={[ui.dim, { marginTop: 16 }]}>🔐 Hesabın iki adımlı doğrulama (Google/Microsoft Authenticator) ile korunur.</Text>
      <Btn title="Giriş yapmadan dene (ücretsiz plan)" kind="ghost" onPress={onGuest} />
    </ScrollView>
  );
}

// 2FA kurulumu: QR yerine aynı telefonda "Authenticator'da aç" bağlantısı + elle girilecek anahtar
function MfaEnrollScreen({ onDone }) {
  const [enr, setEnr] = useState(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);

  async function start() {
    setErr(null);
    try { setEnr(await enrollTotp()); } catch (e) { setErr(e.message); }
  }
  useEffect(() => { start(); }, []);

  async function verify() {
    setBusy(true); setErr(null);
    try { await verifyTotp(enr.factorId, code); onDone(); } catch (e) { setErr(e.message); }
    setBusy(false);
  }
  const grouped = enr ? enr.secret.replace(/(.{4})/g, '$1 ').trim() : '';

  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 30 }} keyboardShouldPersistTaps="handled">
      <Text style={ui.h1}>🔐 İki adımlı doğrulama</Text>
      <Text style={ui.dim}>Hesabını korumak ve ödeme yapabilmek için 2FA kurulumu gerekli. Google Authenticator ya da Microsoft Authenticator kullanabilirsin.</Text>
      {!enr && !err ? <Text style={[ui.dim, { marginTop: 20 }]}>Hazırlanıyor…</Text> : null}
      {enr ? (
        <View>
          <View style={ui.card}>
            <Text style={ui.label}>1) Doğrulayıcı uygulamaya ekle</Text>
            <Btn title="Authenticator uygulamasında aç" onPress={() => Linking.openURL(enr.uri).catch(() => setErr('Doğrulayıcı uygulama bulunamadı. Anahtarı elle gir.'))} small />
            <Text style={[ui.dim, { marginTop: 10 }]}>Açılmazsa uygulamada "Kurulum anahtarı gir" seçeneğine bu anahtarı yaz (basılı tutup kopyalayabilirsin):</Text>
            <Text selectable style={{ color: C.gold, fontSize: 17, fontWeight: '800', letterSpacing: 1, marginTop: 6 }}>{grouped}</Text>
          </View>
          <View style={ui.card}>
            <Text style={ui.label}>2) Uygulamadaki 6 haneli kodu gir</Text>
            <Field placeholder="123456" keyboardType="number-pad" maxLength={6} value={code} onChangeText={v => setCode(v.replace(/\D/g, ''))} style={{ fontSize: 24, letterSpacing: 6, textAlign: 'center' }} />
            <Btn title="Doğrula ve etkinleştir" onPress={verify} loading={busy} disabled={code.length !== 6} />
          </View>
        </View>
      ) : null}
      {err ? <Text style={ui.err}>{err}</Text> : null}
      {err && !enr ? <Btn title="Tekrar dene" kind="ghost" onPress={start} /> : null}
      <Btn title="Çıkış yap" kind="ghost" onPress={signOut} small />
    </ScrollView>
  );
}

// Girişte ikinci adım: authenticator kodu
function MfaVerifyScreen({ onDone }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  async function verify() {
    setBusy(true); setErr(null);
    try { await verifyLogin(code); onDone(); } catch (e) { setErr(e.message); setCode(''); }
    setBusy(false);
  }
  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 40 }} keyboardShouldPersistTaps="handled">
      <Text style={ui.h1}>🔐 Doğrulama kodu</Text>
      <Text style={ui.dim}>Authenticator uygulamandaki 6 haneli "PC Önerici" kodunu gir.</Text>
      <Field placeholder="123456" keyboardType="number-pad" maxLength={6} value={code} onChangeText={v => setCode(v.replace(/\D/g, ''))}
        style={{ fontSize: 26, letterSpacing: 8, textAlign: 'center', marginTop: 16 }} autoFocus />
      <Btn title="Giriş yap" onPress={verify} loading={busy} disabled={code.length !== 6} />
      {err ? <Text style={ui.err}>{err}</Text> : null}
      <Btn title="Farklı hesapla giriş yap" kind="ghost" onPress={signOut} small />
    </ScrollView>
  );
}

// ======================= src/ui/SearchScreen.js =======================
// Arama ekranı: doğal dille arama + filtreler

const BRAND_OPTS = ['Lenovo', 'Asus', 'MSI', 'HP', 'Dell', 'Acer', 'Apple', 'Monster', 'Casper', 'Huawei'];

const DEFAULT_FILTERS = {
  min: '', max: '', type: 'hepsi', purpose: 'genel', minRam: 0, minSsd: 0, brands: [], screen: 'hepsi',
  noRefurb: true, hepsiburada: true, minGpu: null,
};

function SearchScreen({ f, setF, onSearch, premium, onUpgrade }) {
  const [q, setQ] = useState('');
  const [chips, setChips] = useState([]);
  const set = patch => setF({ ...f, ...patch });

  function understand() {
    const { filters, chips: c } = parseQuery(q);
    const next = { ...DEFAULT_FILTERS, hepsiburada: f.hepsiburada };
    if (filters.min) next.min = String(filters.min);
    if (filters.max) next.max = String(filters.max);
    for (const k of ['type', 'purpose', 'minRam', 'minSsd', 'brands', 'screen', 'minGpu']) if (filters[k] != null) next[k] = filters[k];
    if (filters.noRefurb === false) next.noRefurb = false;
    setF(next);
    setChips(c.length ? c : ['Anlayamadım, filtreleri elle seçebilirsin']);
    return next;
  }

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
      <Text style={ui.dim}>Ne aradığını yaz ya da aşağıdan filtre seç. Örnek: "50 bine oyun laptopu, en az 16 GB RAM"</Text>
      <Field placeholder="ör. yazılım için 40-60 bin arası lenovo laptop" value={q} onChangeText={setQ}
        onSubmitEditing={() => q.trim() && onSearch(understand())} returnKeyType="search" />
      <View style={ui.row}>
        <View style={{ flex: 1, marginRight: 8 }}><Btn title="Anla ve öner" onPress={() => q.trim() && onSearch(understand())} disabled={!q.trim()} small /></View>
        <View style={{ flex: 1 }}><Btn title="Sadece filtrele" kind="ghost" onPress={understand} disabled={!q.trim()} small /></View>
      </View>
      {chips.length ? (
        <View style={[ui.chipWrap, { marginTop: 10 }]}>
          <Text style={[ui.dim, { marginRight: 6 }]}>Anladığım:</Text>
          {chips.map((c, i) => <View key={i} style={{ marginRight: 6, marginBottom: 6 }}><Badge text={c} color={C.acc} /></View>)}
        </View>
      ) : null}

      <View style={{ height: 1, backgroundColor: C.line, marginVertical: 16 }} />
      <Text style={ui.label}>Bütçe (TL)</Text>
      <View style={ui.row}>
        <Field style={{ flex: 1, marginRight: 8 }} placeholder="En az" keyboardType="numeric" value={f.min} onChangeText={v => set({ min: v.replace(/\D/g, '') })} />
        <Field style={{ flex: 1 }} placeholder="En çok" keyboardType="numeric" value={f.max} onChangeText={v => set({ max: v.replace(/\D/g, '') })} />
      </View>
      <ChipRow title="Tür" value={f.type} onChange={v => set({ type: v })} options={[['hepsi', 'Hepsi'], ['laptop', 'Laptop'], ['desktop', 'Masaüstü']]} />
      <ChipRow title="Kullanım amacı" value={f.purpose} onChange={v => set({ purpose: v })} options={Object.entries(PURPOSES).map(([k, v]) => [k, v.label])} />
      <ChipRow title="En az RAM" value={f.minRam} onChange={v => set({ minRam: v })} options={[[0, 'Hepsi'], [8, '8 GB+'], [16, '16 GB+'], [32, '32 GB+']]} />
      <ChipRow title="En az SSD" value={f.minSsd} onChange={v => set({ minSsd: v })} options={[[0, 'Hepsi'], [256, '256 GB+'], [500, '512 GB+'], [1000, '1 TB+']]} />
      {f.type !== 'desktop' && (
        <ChipRow title="Ekran (laptop)" value={f.screen} onChange={v => set({ screen: v })} options={[['hepsi', 'Hepsi'], ['kucuk', '13–14"'], ['orta', '15–16"'], ['buyuk', '17"+']]} />
      )}
      <ChipRow title="Marka" value={f.brands} onChange={v => set({ brands: v })} multi options={BRAND_OPTS.map(b => [b, b])} />
      {f.minGpu ? (
        <View style={[ui.rowBetween, { marginBottom: 12 }]}>
          <Text style={ui.label}>En az ekran kartı: {f.minGpu.name}</Text>
          <TouchableOpacity onPress={() => set({ minGpu: null })}><Text style={{ color: C.acc }}>Kaldır</Text></TouchableOpacity>
        </View>
      ) : null}

      <View style={ui.switchRow}>
        <Text style={ui.label}>Yenilenmiş/teşhir ürünleri gizle</Text>
        <Switch value={f.noRefurb} onValueChange={v => set({ noRefurb: v })} />
      </View>
      <View style={ui.switchRow}>
        <Text style={ui.label}>Trendyol</Text>
        <Switch value disabled />
      </View>
      <View style={ui.switchRow}>
        <Text style={ui.label}>{premium ? '' : '🔒 '}Hepsiburada {premium ? '' : '(Premium)'}</Text>
        {premium ? <Switch value={f.hepsiburada} onValueChange={v => set({ hepsiburada: v })} />
          : <Chip label="Aç" locked onPress={onUpgrade} />}
      </View>

      <Btn title="Bilgisayar Öner" onPress={() => onSearch(f)} />
      <Btn title="Örnek veriyle dene (internetsiz demo)" kind="ghost" onPress={() => onSearch(f, true)} small />
      <Text style={[ui.dim, { marginTop: 16 }]}>
        Puanlama: işlemci (seri, nesil, H/HX/U eki), ekran kartı (benchmark tablosu, laptopta watt/TGP), RAM ve SSD, kullanım amacına göre ağırlıklandırılır.
        🏆 en yüksek puan · 💰 en iyi puan/fiyat (en güçlünün en az %70'i) · ⚖️ ikisinin dengesi.
      </Text>
    </ScrollView>
  );
}

// ======================= src/ui/ResultsScreen.js =======================
// Sonuç ekranı: 3 öneri, karşılaştırma, sıralanabilir liste, favori, doğruluk kontrolü

function ResultsScreen({ res, premium, signedIn, favKeys, onToggleFav, onUpgrade, history, onFeedback, feedbackDone }) {
  const [sort, setSort] = useState('puan');
  const [sel, setSel] = useState([]);
  const [showAll, setShowAll] = useState(false);
  const [checkMode, setCheckMode] = useState(false);
  const { rec, list, purpose } = res;
  const maxPerf = list.length ? Math.max(...list.map(p => p.perf)) : 1;
  const sorted = [...list].sort(SORTS[sort].fn);
  const trendOf = p => (premium && history ? priceTrend(history[p.key], p.price) : null);
  const toggleSel = p => setSel(s => (s.includes(p) ? s.filter(x => x !== p) : [...s.slice(-1), p]));
  const fav = p => (signedIn ? { fav: favKeys.includes(p.key), onFav: () => onToggleFav(p) } : {});

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 80 }}>
      {Object.values(res.status).map(s => (
        <Text key={s.label} style={ui.dim}>
          {s.label}: {s.count ? `${s.count} ilan çekildi ✓` : `alınamadı ✗ (${[...new Set(s.errors)].slice(0, 2).join(', ') || 'bilinmiyor'})`}
        </Text>
      ))}
      {res.demo && (
        <View style={ui.banner}>
          <Text style={ui.bannerTxt}>{res.manualDemo ? 'Demo modu: ' : 'Canlı veri alınamadı. '}ÖRNEK veri gösteriliyor. Bunlar gerçek ilan değil, fiyatlar temsili.</Text>
        </View>
      )}
      <Text style={ui.dim}>{list.length} bilgisayar filtrelerine uydu (toplam {res.parsed} geçerli ilan).</Text>
      {!premium && <TouchableOpacity onPress={onUpgrade}><Text style={[ui.dim, { color: C.gold }]}>⭐ Premium: Hepsiburada + 3 kat ilan + tahmini FPS + fiyat geçmişi</Text></TouchableOpacity>}

      {!list.length && <Text style={[ui.h2, { marginTop: 20 }]}>Bu filtrelere uyan bilgisayar yok. Bütçeyi genişletip tekrar dene.</Text>}
      {['top', 'value', 'balanced'].map(k => rec[k] && (
        <ProductCard key={k} kind={k} p={rec[k]} top={rec.top} maxPerf={maxPerf} purpose={purpose} premium={premium}
          trend={trendOf(rec[k])} onUpgrade={onUpgrade} {...fav(rec[k])} />
      ))}
      {rec.top && rec.value && <ComparePanel a={rec.top} b={rec.value} title="🏆 En güçlü vs 💰 Fiyat/performans" />}

      {list.length > 0 && (
        <View style={{ marginTop: 20 }}>
          <TouchableOpacity onPress={() => setShowAll(!showAll)}>
            <Text style={ui.h2}>{showAll ? '▾' : '▸'} Tüm uygun bilgisayarlar ({list.length})</Text>
          </TouchableOpacity>
          {showAll && (
            <View>
              <View style={ui.chipWrap}>
                {Object.entries(SORTS).map(([k, s]) => <Chip key={k} label={s.label} active={sort === k} onPress={() => setSort(k)} />)}
              </View>
              <View style={ui.rowBetween}>
                <Text style={ui.dim}>⇄ ile iki ürün seçip karşılaştır.</Text>
                {signedIn && !res.demo ? (
                  <TouchableOpacity onPress={() => setCheckMode(!checkMode)}>
                    <Text style={{ color: checkMode ? C.acc : C.dim, fontSize: 13 }}>{checkMode ? '✓ Kontrol modu' : '🧪 Doğruluk kontrolü'}</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
              {checkMode && <Text style={[ui.dim, { color: C.warn }]}>Her ilanın başlığı ile okunan özellikleri karşılaştır: doğruysa ✓, yanlışsa ✗. Sonuç Hesap ekranında doğruluk yüzdesi olarak görünür.</Text>}
            </View>
          )}
          {sel.length === 2 && <ComparePanel a={sel[0]} b={sel[1]} title="Seçtiğin iki bilgisayar" />}
          {showAll && sorted.slice(0, 80).map(p => {
            const on = sel.includes(p);
            const done = feedbackDone[p.key];
            const f = fav(p);
            return (
              <View key={p.key + p.source} style={[ui.card, { padding: 12, marginTop: 10 }, on && { borderColor: C.acc }]}>
                <View style={ui.row}>
                  <TouchableOpacity style={[ui.row, { flex: 1 }]} onPress={() => openUrl(p.url)}>
                    <Thumb uri={p.image} />
                    <View style={{ flex: 1, marginLeft: 10 }}>
                      <Text style={ui.name} numberOfLines={2}>{p.title}</Text>
                      <Text style={{ color: C.acc, fontWeight: '700', marginTop: 4 }}>{fmtTL(p.price)} · puan {Math.round(p.perf / maxPerf * 100)} · {p.source}</Text>
                    </View>
                  </TouchableOpacity>
                  <View style={{ marginLeft: 8, alignItems: 'center' }}>
                    {f.onFav && <TouchableOpacity onPress={f.onFav}><Text style={{ fontSize: 20 }}>{f.fav ? '❤️' : '🤍'}</Text></TouchableOpacity>}
                    <TouchableOpacity onPress={() => toggleSel(p)} style={{ marginTop: 8, width: 34, height: 34, borderRadius: 17, borderWidth: 1, borderColor: on ? C.acc : C.line, backgroundColor: on ? C.acc : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                      <Text style={{ color: C.text }}>{on ? '✓' : '⇄'}</Text>
                    </TouchableOpacity>
                  </View>
                </View>
                <SpecLine p={p} />
                <TrendLine trend={trendOf(p)} />
                <WarnList items={bottlenecks(p, purpose).filter(w => w.level === 'warn')} />
                {checkMode && (
                  done != null ? <Text style={[ui.dimSmall, { color: done ? C.good : C.bad }]}>{done ? '✓ Doğru olarak işaretlendi' : '✗ Hatalı olarak işaretlendi'}</Text> : (
                    <View style={[ui.row, { marginTop: 8 }]}>
                      <Text style={[ui.dim, { flex: 1, marginBottom: 0 }]}>Özellikler doğru mu?</Text>
                      <TouchableOpacity onPress={() => onFeedback(p, true)} style={{ paddingHorizontal: 14, paddingVertical: 6 }}><Text style={{ color: C.good, fontSize: 18 }}>✓</Text></TouchableOpacity>
                      <TouchableOpacity onPress={() => onFeedback(p, false)} style={{ paddingHorizontal: 14, paddingVertical: 6 }}><Text style={{ color: C.bad, fontSize: 18 }}>✗</Text></TouchableOpacity>
                    </View>
                  )
                )}
              </View>
            );
          })}
        </View>
      )}
      <Text style={[ui.dim, { marginTop: 20 }]}>Puanlar ve FPS değerleri yaklaşıktır (±%25). İşlemci/ekran kartı değerleri uygulamadaki benchmark tablosundan gelir.</Text>
    </ScrollView>
  );
}

// ======================= src/ui/AccountScreen.js =======================
// Hesap: plan / abonelik, bildirimler, favoriler, doğruluk istatistiği, çıkış

const fmtDate = s => { try { return new Date(s).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { return s; } };
const fmtTime = s => { try { return new Date(s).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch (e) { return s; } };

function AccountScreen({ guest, user, sub, premium, notifications, favorites, stats, onUpgrade, checkoutBusy, onSignOut, onLogin, onRemoveFav, onRefresh }) {
  if (guest) {
    return (
      <ScrollView contentContainerStyle={{ padding: 16 }}>
        <Text style={ui.h2}>Misafir modundasın</Text>
        <Text style={ui.dim}>Premium, favoriler, fiyat geçmişi ve bildirimler için giriş yapman gerekiyor.</Text>
        <Btn title="Giriş yap / Kayıt ol" onPress={onLogin} />
      </ScrollView>
    );
  }
  const features = [
    ['Kaynaklar', 'Trendyol', 'Trendyol + Hepsiburada'],
    ['Taranan sayfa', `${PLAN.free.pages}`, `${PLAN.premium.pages} (3 kat ilan)`],
    ['Tahmini oyun FPS', '—', '✓'],
    ['Fiyat geçmişi', '—', '✓'],
    ['Favori', `${PLAN.free.favorites}`, 'Sınırsız'],
  ];
  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 80 }}>
      <View style={ui.card}>
        <Text style={ui.label}>{user?.email}</Text>
        <Text style={[ui.dim, { color: C.good }]}>🔐 İki adımlı doğrulama aktif</Text>
      </View>

      <View style={[ui.card, premium && { borderColor: C.gold }]}>
        <View style={ui.rowBetween}>
          <Text style={ui.h2}>{premium ? '⭐ Premium üyesin' : 'Ücretsiz plan'}</Text>
          <Badge text={premium ? 'PREMIUM' : 'ÜCRETSİZ'} color={premium ? C.gold : C.dim} />
        </View>
        {premium && sub?.current_period_end ? (
          <Text style={ui.dim}>{sub.cancel_at_period_end ? 'İptal edildi; ' : 'Yenilenme: '}{fmtDate(sub.current_period_end)}{sub.cancel_at_period_end ? ' tarihine kadar açık' : ''}</Text>
        ) : null}
        {features.map(([k, a, b]) => (
          <View key={k} style={[ui.rowBetween, { paddingVertical: 4 }]}>
            <Text style={[ui.dim, { flex: 1.2, marginBottom: 0 }]}>{k}</Text>
            <Text style={[ui.dim, { flex: 1, marginBottom: 0, textAlign: 'center', color: premium ? C.dim : C.text }]}>{a}</Text>
            <Text style={[ui.dim, { flex: 1.3, marginBottom: 0, textAlign: 'right', color: premium ? C.gold : C.text }]}>{b}</Text>
          </View>
        ))}
        {!premium && (
          <View>
            <Btn title={`Premium'a geç · ${PREMIUM_PRICE_TEXT}`} kind="gold" onPress={onUpgrade} loading={checkoutBusy} />
            <Text style={[ui.dim, { marginTop: 8 }]}>Ödeme Polar'ın güvenli sayfasında yapılır (test ortamı). Test kartı: 4242 4242 4242 4242 · ileri bir tarih · herhangi bir CVC. Ödeme onaylanınca burada bildirim alırsın.</Text>
          </View>
        )}
      </View>

      <View style={ui.card}>
        <View style={ui.rowBetween}>
          <Text style={ui.h2}>🔔 Bildirimler</Text>
          <TouchableOpacity onPress={onRefresh}><Text style={{ color: C.acc }}>Yenile</Text></TouchableOpacity>
        </View>
        {!notifications.length && <Text style={ui.dim}>Henüz bildirim yok.</Text>}
        {notifications.map(n => (
          <View key={n.id} style={{ paddingVertical: 8, borderTopWidth: 1, borderTopColor: C.line }}>
            <Text style={[ui.label, { marginBottom: 2, color: n.kind === 'payment' ? C.good : n.kind === 'warn' ? C.warn : C.text }]}>{n.read ? '' : '● '}{n.title}</Text>
            {n.body ? <Text style={ui.dim}>{n.body}</Text> : null}
            <Text style={[ui.dim, { fontSize: 11 }]}>{fmtTime(n.created_at)}</Text>
          </View>
        ))}
      </View>

      <View style={ui.card}>
        <Text style={ui.h2}>❤️ Favoriler ({favorites.length}{premium ? '' : `/${PLAN.free.favorites}`})</Text>
        {!favorites.length && <Text style={ui.dim}>Sonuç ekranında 🤍'ye dokunarak ekleyebilirsin.</Text>}
        {favorites.map(fv => (
          <View key={fv.product_key} style={[ui.row, { paddingVertical: 8, borderTopWidth: 1, borderTopColor: C.line }]}>
            <TouchableOpacity style={[ui.row, { flex: 1 }]} onPress={() => openUrl(fv.item.url)}>
              <Thumb uri={fv.item.image} />
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={ui.name} numberOfLines={2}>{fv.item.title}</Text>
                <Text style={{ color: C.acc, fontWeight: '700' }}>{fmtTL(fv.item.price)} · {fv.item.source}</Text>
              </View>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => onRemoveFav(fv.product_key)} style={{ padding: 8 }}><Text style={{ color: C.bad }}>Sil</Text></TouchableOpacity>
          </View>
        ))}
      </View>

      <View style={ui.card}>
        <Text style={ui.h2}>🧪 Ayrıştırma doğruluğu</Text>
        {stats && stats.n ? (
          <Text style={ui.dim}>Kontrol ettiğin {stats.n} gerçek ilanın {stats.ok} tanesi doğru okundu: <Text style={{ color: C.good, fontWeight: '800' }}>%{Math.round(100 * stats.ok / stats.n)}</Text></Text>
        ) : <Text style={ui.dim}>Sonuç listesinde "Doğruluk kontrolü"nü açıp ilanları ✓/✗ ile işaretle; gerçek ilanlardaki doğruluk oranı burada çıkar.</Text>}
      </View>

      <Btn title="Çıkış yap" kind="ghost" onPress={onSignOut} />
    </ScrollView>
  );
}

// ======================= App.js =======================
// PC Önerici v2 — giriş + 2FA, Polar aboneliği, canlı ilan analizi

const TOP_PAD = Platform.OS === 'android' ? (StatusBar.currentHeight || 24) + 6 : 54;

export default function App() {
  const [stage, setStage] = useState(backendConfigured ? 'loading' : 'guest');
  const [user, setUser] = useState(null);
  const [sub, setSub] = useState(null);
  const [notifs, setNotifs] = useState([]);
  const [favs, setFavs] = useState([]);
  const [stats, setStats] = useState(null);
  const [toast, setToast] = useState(null);
  const [tab, setTab] = useState('search');
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState({});
  const [history, setHistory] = useState(null);
  const [feedbackDone, setFeedbackDone] = useState({});
  const [checkoutBusy, setCheckoutBusy] = useState(false);

  const premium = stage === 'ready' && isPremium(sub);
  const plan = premium ? PLAN.premium : PLAN.free;
  const signedIn = stage === 'ready';
  const unread = notifs.filter(n => !n.read).length;

  // ---- Oturum durumu ----
  async function refreshAuth() {
    try {
      const s = await getAuthState();
      setUser(s.user);
      setStage(prev => (prev === 'guest' && s.stage === 'signedOut' ? 'guest' : s.stage));
    } catch (e) { setStage('signedOut'); }
  }
  useEffect(() => {
    if (!backendConfigured) return undefined;
    refreshAuth();
    return onAuthChange(refreshAuth);
  }, []);

  // ---- Kullanıcı verileri + Realtime (ödeme bildirimi anında gelir) ----
  async function loadUserData() {
    if (!user) return;
    const [s, n, f, st] = await Promise.all([
      getSubscription(user.id).catch(() => null), listNotifications().catch(() => []),
      listFavorites().catch(() => []), feedbackStats().catch(() => null),
    ]);
    setSub(s); setNotifs(n); setFavs(f); setStats(st);
  }
  useEffect(() => {
    if (stage !== 'ready' || !user) return undefined;
    loadUserData();
    const off = subscribeUser(user.id, {
      onSubscription: row => row && setSub(row),
      onNotification: row => { if (!row) return; setNotifs(prev => [row, ...prev.filter(x => x.id !== row.id)]); setToast(row); },
    });
    // Ödeme sayfasından uygulamaya dönünce durumu tazele
    const app = AppState.addEventListener('change', s => { if (s === 'active') loadUserData(); });
    return () => { off(); app.remove(); };
  }, [stage, user && user.id]);

  // ---- Arama ----
  async function doSearch(f, useDemo) {
    setBusy(true); setLive({}); setHistory(null); setFeedbackDone({});
    const r = await runSearch(f, { plan, useDemo, onStatus: setLive });
    setRes(r); setTab('results'); setBusy(false);
    if (signedIn && !r.demo) {
      recordPrices(r.list).catch(() => {});
      if (premium) getPriceHistory(r.list.slice(0, 40).map(p => p.key)).then(setHistory).catch(() => {});
    }
  }

  // ---- Premium (Polar checkout) ----
  function goLogin() {
    if (!backendConfigured) { setToast({ kind: 'warn', title: 'Sunucu ayarlanmadı', body: 'Giriş ve Premium için src/config.js içine Supabase adresini ve anahtarını yaz.' }); return; }
    setStage('signedOut');
  }
  async function upgrade() {
    if (!signedIn) { goLogin(); return; }
    setCheckoutBusy(true);
    try {
      const url = await startCheckout();
      setToast({ kind: 'info', title: 'Ödeme sayfası açılıyor', body: 'Test kartı: 4242 4242 4242 4242 · ileri tarih · herhangi CVC. Ödeme onaylanınca burada bildirim alacaksın.' });
      await Linking.openURL(url);
    } catch (e) { setToast({ kind: 'error', title: 'Ödeme başlatılamadı', body: e.message }); }
    setCheckoutBusy(false);
  }

  async function toggleFav(p) {
    const has = favs.some(f => f.product_key === p.key);
    try {
      if (has) { await removeFavorite(p.key); setFavs(favs.filter(f => f.product_key !== p.key)); return; }
      if (favs.length >= plan.favorites) { setToast({ kind: 'warn', title: 'Favori sınırı', body: `Ücretsiz planda en fazla ${plan.favorites} favori. Premium'da sınırsız.` }); return; }
      await addFavorite(p);
      setFavs([{ product_key: p.key, item: p, created_at: new Date().toISOString() }, ...favs]);
    } catch (e) { setToast({ kind: 'error', title: 'Favori kaydedilemedi', body: e.message }); }
  }
  async function feedback(p, ok) {
    setFeedbackDone(d => ({ ...d, [p.key]: ok }));
    try { await sendFeedback(p, ok); setStats(await feedbackStats()); } catch (e) { setToast({ kind: 'error', title: 'Kaydedilemedi', body: e.message }); }
  }
  async function openAccount() {
    setTab('account');
    if (unread && user) { await markAllRead(user.id).catch(() => {}); setTimeout(() => setNotifs(n => n.map(x => ({ ...x, read: true }))), 1500); }
  }

  // ---- Ekranlar ----
  const shell = children => (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: TOP_PAD }}>
      <StatusBar barStyle="light-content" />
      {children}
      <Toast toast={toast} onHide={() => setToast(null)} />
    </View>
  );
  if (stage === 'loading') return shell(<ActivityIndicator style={{ marginTop: 80 }} size="large" color={C.acc} />);
  if (stage === 'signedOut') return shell(<AuthScreen onGuest={() => setStage('guest')} />);
  if (stage === 'needsEnroll') return shell(<MfaEnrollScreen onDone={refreshAuth} />);
  if (stage === 'needsVerify') return shell(<MfaVerifyScreen onDone={refreshAuth} />);

  if (busy) {
    return shell(
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <ActivityIndicator size="large" color={C.acc} />
        <Text style={[ui.h2, { marginTop: 16 }]}>Siteler taranıyor…</Text>
        {Object.values(live).map(s => <Text key={s.label} style={ui.dim}>{s.label}: {s.done}/{s.total} sayfa · {s.count} ilan</Text>)}
      </View>
    );
  }

  const TabBtn = ({ k, label, onPress }) => (
    <TouchableOpacity onPress={onPress || (() => setTab(k))} style={{ flex: 1, alignItems: 'center', paddingVertical: 12 }}>
      <Text style={{ color: tab === k ? C.acc : C.dim, fontWeight: tab === k ? '800' : '500' }}>{label}</Text>
    </TouchableOpacity>
  );
  return shell(
    <View style={{ flex: 1 }}>
      <View style={[ui.rowBetween, { paddingHorizontal: 16, paddingBottom: 8 }]}>
        <Text style={[ui.h1, { marginBottom: 0, fontSize: 22 }]}>💻 PC Önerici</Text>
        <View style={ui.row}>
          <Badge text={premium ? '⭐ PREMIUM' : stage === 'guest' ? 'MİSAFİR' : 'ÜCRETSİZ'} color={premium ? C.gold : C.dim} />
          {signedIn && (
            <TouchableOpacity onPress={openAccount} style={{ marginLeft: 12 }}>
              <Text style={{ fontSize: 20 }}>🔔{unread ? <Text style={{ color: C.bad, fontSize: 13, fontWeight: '800' }}> {unread}</Text> : null}</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
      {!backendConfigured && <Text style={[ui.dim, { paddingHorizontal: 16, color: C.warn }]}>Sunucu ayarlanmadı (src/config.js). Uygulama misafir modunda çalışıyor.</Text>}
      <View style={{ flex: 1 }}>
        {tab === 'search' && <SearchScreen f={filters} setF={setFilters} onSearch={doSearch} premium={premium} onUpgrade={upgrade} />}
        {tab === 'results' && res && (
          <ResultsScreen res={res} premium={premium} signedIn={signedIn} favKeys={favs.map(f => f.product_key)} onToggleFav={toggleFav}
            onUpgrade={upgrade} history={history} onFeedback={feedback} feedbackDone={feedbackDone} />
        )}
        {tab === 'account' && (
          <AccountScreen guest={!signedIn} user={user} sub={sub} premium={premium} notifications={notifs} favorites={favs} stats={stats}
            onUpgrade={upgrade} checkoutBusy={checkoutBusy} onSignOut={async () => { await signOut(); setTab('search'); }}
            onLogin={goLogin} onRemoveFav={k => toggleFav({ key: k })} onRefresh={loadUserData} />
        )}
      </View>
      <View style={{ flexDirection: 'row', borderTopWidth: 1, borderTopColor: C.line, backgroundColor: C.card, paddingBottom: Platform.OS === 'ios' ? 18 : 0 }}>
        <TabBtn k="search" label="🔍 Ara" />
        <TabBtn k="results" label="📋 Sonuçlar" onPress={() => res && setTab('results')} />
        <TabBtn k="account" label={`👤 Hesap${unread ? ` (${unread})` : ''}`} onPress={openAccount} />
      </View>
    </View>
  );
}
