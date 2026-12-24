// Ayrıştırıcı doğruluğunu ölçer: node scripts/accuracy.mjs [etiketli.json]
// Her kayıt: { title, cpu, gpu, ram, ssd, type } — elle doğrulanmış doğru değerler.
import { readFileSync } from 'node:fs';
import { parseListing } from '../src/engine/parse.js';

const file = process.argv[2] || new URL('../tests/fixtures/titles.json', import.meta.url);
const rows = JSON.parse(readFileSync(file, 'utf8'));
const fields = ['cpu', 'gpu', 'ram', 'ssd', 'type'];
const ok = Object.fromEntries(fields.map(f => [f, 0]));
let allOk = 0, parsed = 0;
const misses = [];
for (const r of rows) {
  const p = parseListing({ title: r.title, price: 30000, source: 'test' });
  if (!p) { misses.push(`AYRIŞTIRILAMADI: ${r.title}`); continue; }
  parsed++;
  const got = { cpu: p.cpu.name, gpu: p.gpu.name, ram: p.ram, ssd: p.ssd, type: p.type };
  let rowOk = true;
  for (const f of fields) {
    if (String(got[f]) === String(r[f])) ok[f]++;
    else { rowOk = false; misses.push(`${f}: beklenen "${r[f]}", bulunan "${got[f]}"  ←  ${r.title.slice(0, 70)}`); }
  }
  if (rowOk) allOk++;
}
const pct = n => (100 * n / rows.length).toFixed(1) + '%';
console.log(`Kayıt: ${rows.length}  ·  ayrıştırılan: ${pct(parsed)}  ·  tamamen doğru: ${pct(allOk)}`);
for (const f of fields) console.log(`  ${f.padEnd(5)} ${pct(ok[f])}`);
if (misses.length) { console.log('\nHatalar:'); misses.forEach(m => console.log('  - ' + m)); }
