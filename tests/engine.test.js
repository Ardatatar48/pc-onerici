import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseListing, parseCpu, productKey } from '../src/engine/parse.js';
import { scoreListing, recommend, applyFilters, compareTwo, bottlenecks, fpsEstimate, dedupe } from '../src/engine/score.js';
import { DEMO_LISTINGS } from '../src/data/demo.js';

const fixtures = JSON.parse(readFileSync(new URL('./fixtures/titles.json', import.meta.url)));

test('etiketli başlıkların hepsi doğru ayrıştırılır', () => {
  for (const r of fixtures) {
    const p = parseListing({ title: r.title, price: 30000 });
    assert.ok(p, 'ayrıştırılamadı: ' + r.title);
    assert.equal(p.cpu.name, r.cpu, r.title);
    assert.equal(p.gpu.name, r.gpu, r.title);
    assert.equal(p.ram, r.ram, r.title);
    assert.equal(p.ssd, r.ssd, r.title);
    assert.equal(p.type, r.type, r.title);
  }
});

test('aksesuar ve parça ilanları elenir', () => {
  for (const t of ['MSI RTX 4060 Ventus 2X 8GB GDDR6 Ekran Kartı', 'AMD Ryzen 7 7700 İşlemci Kutulu',
    'Lenovo Legion i7 uyumlu 230W adaptör', 'Laptop Çantası 15.6 inç'])
    assert.equal(parseListing({ title: t, price: 5000 }), null, t);
});

test('nesil karşılaştırmaları mantıklı', () => {
  const s = n => parseCpu(n).score;
  assert.ok(s('i7-13700H') > s('i7-12700H'));
  assert.ok(s('i7-12700H') > s('i5-12450H'));
  assert.ok(s('Ryzen 7 7700') > s('i5-11400H'), 'AMD 7700 > i5 11. nesil');
  assert.ok(s('i5-13450HX') > s('i5-1335U'), 'HX > U');
});

test('TGP laptop GPU puanını etkiler', () => {
  const hi = parseListing({ title: 'X Laptop i7-13620H 16GB 1TB SSD RTX 4060 140W 15.6"', price: 1 });
  const lo = parseListing({ title: 'X Laptop i7-13620H 16GB 1TB SSD RTX 4060 75W 15.6"', price: 1 });
  assert.equal(hi.gpu.tgp, 140); assert.equal(lo.gpu.tgp, 75);
  assert.ok(hi.gpu.raw > lo.gpu.raw);
  const adp = parseListing({ title: 'X Laptop i7-13620H 16GB 1TB SSD RTX 4060 15.6" 230W adaptör', price: 1 });
  assert.equal(adp.gpu.tgp, undefined, 'adaptör watt TGP sayılmaz');
});

test('öneriler tutarlı: ekonomik ve dengeli seçenek en güçlüden ucuz', () => {
  const list = dedupe(DEMO_LISTINGS.map(parseListing).filter(Boolean));
  for (const purpose of ['genel', 'oyun', 'yazilim', 'video', 'ofis']) {
    const scored = applyFilters(list.map(p => scoreListing(p, purpose)), { purpose, type: 'hepsi' });
    const r = recommend(scored);
    assert.ok(r.top);
    for (const k of ['value', 'balanced']) if (r[k]) {
      assert.ok(r[k].price < r.top.price, `${purpose}/${k} pahalı`);
      assert.ok(r[k].perf <= r.top.perf);
    }
    assert.notEqual(r.value, r.balanced);
  }
});

test('oyun amacında dahili grafikli cihazlar elenir', () => {
  const list = DEMO_LISTINGS.map(parseListing).filter(Boolean).map(p => scoreListing(p, 'oyun'));
  assert.ok(applyFilters(list, { purpose: 'oyun' }).every(p => !p.gpu.integrated));
});

test('karşılaştırma metni güçlü olanı doğru seçer', () => {
  const a = scoreListing(parseListing({ title: 'Masaüstü Ryzen 7 7700 32GB 1TB SSD RTX 4060 Ti', price: 55000 }), 'oyun');
  const b = scoreListing(parseListing({ title: 'Masaüstü Intel Core i5-11400 16GB 512GB SSD RTX 3050', price: 28000 }), 'oyun');
  const c = compareTwo(b, a);
  assert.equal(c.better, a);
  assert.match(c.verdict, /daha güçlü/);
});

test('darboğaz uyarıları', () => {
  const p = parseListing({ title: 'Acer Aspire 7 Intel Core i5-1335U 8GB 512GB SSD RTX 3060 15.6" 60Hz Laptop', price: 1 });
  const w = bottlenecks(p, 'oyun').map(x => x.text).join(' | ');
  assert.match(w, /Darboğaz/);
  assert.match(w, /RAM/);
  assert.match(w, /60 Hz/);
  const ok = parseListing({ title: 'Asus TUF i7-13620H 16GB 1TB SSD RTX 4060 15.6" 144Hz Laptop', price: 1 });
  assert.ok(!bottlenecks(ok, 'oyun').some(x => x.level === 'warn'));
});

test('FPS tahmini sıralaması mantıklı', () => {
  const f = t => fpsEstimate(parseListing({ title: t, price: 1 }));
  const igpu = f('Laptop Intel Core i5-1235U 8GB 512GB SSD Iris Xe 15.6"');
  const rtx = f('Laptop Intel Core i7-13620H 16GB 1TB SSD RTX 4060 15.6"');
  for (let i = 0; i < 3; i++) assert.ok(rtx[i].fps > igpu[i].fps * 3);
  assert.equal(rtx.find(g => g.game === 'Cyberpunk 2077').level, 'good');
  assert.equal(igpu.find(g => g.game === 'Cyberpunk 2077').level, 'bad');
});

test('ürün anahtarı URL ürün numarasından üretilir', () => {
  assert.equal(productKey({ url: 'https://www.trendyol.com/lenovo/loq-p-123456?x=1', source: 'Trendyol' }), 'tr:123456');
  assert.match(productKey({ title: 'Bir laptop', source: 'Örnek' }), /^t:/);
});
