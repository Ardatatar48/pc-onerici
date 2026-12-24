import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseQuery } from '../src/engine/nlsearch.js';

const q = s => parseQuery(s).filters;

test('bütçe ifadeleri', () => {
  assert.equal(q('50 bine oyun laptopu').max, 50000);
  assert.equal(q('en fazla 45.000 TL laptop').max, 45000);
  assert.deepEqual([q('30-60 bin arası bilgisayar').min, q('30-60 bin arası bilgisayar').max], [30000, 60000]);
  assert.deepEqual([q('30 bin ile 60 bin arası').min, q('30 bin ile 60 bin arası').max], [30000, 60000]);
  assert.equal(q('40k üstü masaüstü').min, 40000);
  assert.equal(q('rtx 4060 laptop').max, undefined, 'GPU model numarası para sayılmaz');
  assert.equal(q('16 gb ram laptop').max, undefined);
});

test('amaç, tür, RAM, SSD, marka, ekran', () => {
  const f = q('yazılım için 16gb ram 1tb ssd lenovo veya asus 14 inç laptop 60 bin');
  assert.equal(f.purpose, 'yazilim');
  assert.equal(f.type, 'laptop');
  assert.equal(f.minRam, 16);
  assert.equal(f.minSsd, 1000);
  assert.deepEqual(f.brands, ['Lenovo', 'Asus']);
  assert.equal(f.screen, 'kucuk');
  assert.equal(f.max, 60000);
  assert.equal(q('oyun için masaüstü pc').type, 'desktop');
  assert.equal(q('okul için ucuz laptop').purpose, 'ofis');
});

test('en az ekran kartı', () => {
  const f = q('en az rtx 4060 olan oyun laptopu 70 bin');
  assert.equal(f.minGpu.name, 'RTX 4060');
  assert.equal(f.max, 70000);
});
