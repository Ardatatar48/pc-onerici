// Benchmark tabloları. Değerler yaklaşık göreli puanlardır (UserBenchmark / PassMark /
// Tom's Hardware GPU sıralaması tarzı). Masaüstü RTX 4090 = 100.

export const GPU_DESK = {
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
export const GPU_LAP = {
  rtx5090: 72, rtx5080: 60, rtx5070ti: 47, rtx5070: 38, rtx5060: 33, rtx5050: 25,
  rtx4090: 64, rtx4080: 54, rtx4070: 36, rtx4060: 30, rtx4050: 24,
  rtx3080ti: 40, rtx3080: 34, rtx3070ti: 30, rtx3070: 27, rtx3060: 22, rtx3050ti: 14, rtx3050: 13,
  rtx2080: 23, rtx2070: 19, rtx2060: 15, rtx2050: 9, gtx1660ti: 14, gtx1650ti: 11, gtx1650: 10,
  mx570: 7, mx550: 6, mx450: 5, mx350: 3, mx330: 3, mx250: 3,
  rx7900m: 44, rx7700s: 30, rx7600mxt: 28, rx7600m: 25, rx7600s: 24, rx6850mxt: 36, rx6800m: 32,
  rx6800s: 28, rx6700m: 26, rx6700s: 22, rx6650m: 24, rx6600m: 22, rx6600s: 19, rx6550m: 12,
  rx6500m: 11, rx5600m: 14, rx5500m: 10, arca770m: 24, arca730m: 18, arca550m: 15, arca370m: 9,
};

export const IGPU = [
  [/radeon\s*890m/, 11, 'Radeon 890M'], [/radeon\s*880m/, 9.5, 'Radeon 880M'],
  [/radeon\s*780m/, 9, 'Radeon 780M'], [/radeon\s*760m/, 7, 'Radeon 760M'],
  [/radeon\s*680m/, 8, 'Radeon 680M'], [/radeon\s*660m/, 5, 'Radeon 660M'],
  [/arc\s*140v/, 10, 'Intel Arc 140V'], [/arc\s*130v/, 8.5, 'Intel Arc 130V'],
  [/iris\s*xe/, 4, 'Intel Iris Xe'], [/\buhd\b/, 2, 'Intel UHD'],
];

// İşlemci formülünün sabitleri
export const INTEL_TIER = { 3: 38, 5: 55, 7: 68, 9: 80 };
export const INTEL_GEN_ADJ = { 6: -24, 7: -20, 8: -15, 9: -12, 10: -8, 11: -5, 12: 0, 13: 4, 14: 6 };
export const AMD_TIER = { 3: 38, 5: 55, 7: 68, 9: 80 };

// Tahmini FPS modeli (1080p, yüksek ayar, upscaling kapalı).
// fps ≈ yumuşak-min(gpu * G, cpu * C). Masaüstü RTX 4060 + güçlü işlemci ile kalibre edildi.
export const GAMES = [
  { name: 'CS2', gpuK: 9.0, cpuK: 4.0 },
  { name: 'GTA V', gpuK: 4.2, cpuK: 2.25 },
  { name: 'Cyberpunk 2077', gpuK: 2.1, cpuK: 1.6 },
];

export const BRANDS = [
  ['apple', 'Apple'], ['macbook', 'Apple'], ['lenovo', 'Lenovo'], ['asus', 'Asus'], ['msi', 'MSI'],
  ['hp', 'HP'], ['hewlett', 'HP'], ['dell', 'Dell'], ['acer', 'Acer'], ['monster', 'Monster'],
  ['casper', 'Casper'], ['excalibur', 'Casper'], ['huawei', 'Huawei'], ['samsung', 'Samsung'],
  ['microsoft', 'Microsoft'], ['gigabyte', 'Gigabyte'], ['razer', 'Razer'], ['xiaomi', 'Xiaomi'],
  ['lg', 'LG'], ['toshiba', 'Toshiba'], ['dynabook', 'Toshiba'], ['game garaj', 'Game Garaj'],
];
