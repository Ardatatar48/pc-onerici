import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractProducts, parseTrPrice, normalizeImage } from '../src/services/scraper.js';

test('Türkçe fiyat biçimleri', () => {
  assert.equal(parseTrPrice('45.999,00 TL'), 45999);
  assert.equal(parseTrPrice('1.249.999'), 1249999);
  assert.equal(parseTrPrice('45999.9'), 45999.9);
  assert.equal(parseTrPrice(42999), 42999);
});

test('Trendyol JSON cevabından ürün, fiyat, link, görsel', () => {
  const json = { result: { products: [{ name: 'LOQ Intel Core i5 13450HX 16GB 512GB SSD RTX4050', brand: { name: 'Lenovo' },
    price: { originalPrice: 49999, sellingPrice: 44999, discountedPrice: 42999 }, url: '/lenovo/loq-p-123',
    images: ['/ty1500/product/media/images/a.jpg'], ratingScore: { averageRating: 4.6, totalCount: 120 } }] } };
  const [p] = extractProducts(JSON.stringify(json), 'https://www.trendyol.com', 'Trendyol');
  assert.equal(p.title, 'Lenovo LOQ Intel Core i5 13450HX 16GB 512GB SSD RTX4050');
  assert.equal(p.price, 42999);
  assert.equal(p.url, 'https://www.trendyol.com/lenovo/loq-p-123');
  assert.equal(p.image, 'https://cdn.dsmcdn.com/ty1500/product/media/images/a.jpg');
  assert.equal(p.rating, 4.6);
});

test('HTML içine gömülü JSON (Hepsiburada tarzı)', () => {
  const state = { a: { list: [{ productName: 'Asus TUF F15 Intel Core i7-13620H 16GB 1TB SSD RTX 4060',
    prices: [{ value: '58.999,00 TL' }], url: '/asus-tuf-p-HBC1', image: 'https://productimages.hepsiburada.net/s/1/{size}/x.jpg' }] }, pad: 'x'.repeat(600) };
  const html = `<html><script>window.__STATE__ = ${JSON.stringify(state)};</script></html>`;
  const [p] = extractProducts(html, 'https://www.hepsiburada.com', 'Hepsiburada');
  assert.equal(p.price, 58999);
  assert.equal(p.url, 'https://www.hepsiburada.com/asus-tuf-p-HBC1');
  assert.equal(p.image, 'https://productimages.hepsiburada.net/s/1/300/x.jpg');
});

test('görsel adresi normalleştirme', () => {
  assert.equal(normalizeImage('//cdn.x.com/a.jpg', 'Trendyol'), 'https://cdn.x.com/a.jpg');
  assert.equal(normalizeImage('javascript:alert(1)', 'Trendyol'), '');
});
