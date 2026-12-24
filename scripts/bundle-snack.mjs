// Modüler kaynağı Expo Snack'e tek dosya olarak yapıştırılabilecek snack/App.js'e birleştirir.
// Kullanım: node scripts/bundle-snack.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ORDER = [
  'src/config.js', 'src/data/benchmarks.js', 'src/data/demo.js',
  'src/engine/parse.js', 'src/engine/score.js', 'src/engine/nlsearch.js',
  'src/services/scraper.js', 'src/services/search.js', 'src/services/backend-core.js', 'src/services/backend.js',
  'src/ui/components.js', 'src/ui/AuthScreens.js', 'src/ui/SearchScreen.js', 'src/ui/ResultsScreen.js', 'src/ui/AccountScreen.js',
  'App.js',
];

const externals = new Map(); // modül → { def, named:Set }
const IMPORT_RE = /^import\s+([\s\S]*?)\s+from\s+['"]([^'"]+)['"];?[ \t]*\n/gm;
const parts = [];

for (const rel of ORDER) {
  let src = readFileSync(join(root, rel), 'utf8');
  src = src.replace(IMPORT_RE, (_, spec, mod) => {
    if (mod.startsWith('.')) return '';
    const e = externals.get(mod) || { def: null, named: new Set() };
    const m = spec.match(/^([A-Za-z_$][\w$]*)?\s*,?\s*(?:\{([\s\S]*)\})?$/);
    if (m && m[1]) e.def = m[1];
    if (m && m[2]) m[2].split(',').map(s => s.trim()).filter(Boolean).forEach(n => e.named.add(n));
    externals.set(mod, e);
    return '';
  });
  if (rel !== 'App.js') {
    if (/export default/.test(src)) throw new Error(`${rel}: export default yalnızca App.js'te olabilir`);
  }
  src = src.replace(/^export (?!default)(async function|function|const|let|class)/gm, '$1');
  parts.push(`// ======================= ${rel} =======================\n${src.trim()}\n`);
}

const order = ['react', 'react-native'];
const mods = [...externals.keys()].sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99));
const importLines = mods.map(mod => {
  const { def, named } = externals.get(mod);
  const n = named.size ? `{ ${[...named].sort().join(', ')} }` : '';
  return `import ${[def, n].filter(Boolean).join(', ')} from '${mod}';`;
});

const header = `// PC Önerici v2 — Expo Snack için tek dosya (scripts/bundle-snack.mjs ile üretildi; asıl kaynak src/ klasöründe).
// Snack'te gerekli paketler: @supabase/supabase-js, @react-native-async-storage/async-storage
// AYAR: aşağıdaki "src/config.js" bölümünde SUPABASE_URL ve SUPABASE_KEY değerlerini doldur.
`;
mkdirSync(join(root, 'snack'), { recursive: true });
const out = header + importLines.join('\n') + '\n\n' + parts.join('\n');
writeFileSync(join(root, 'snack/App.js'), out);
console.log(`snack/App.js yazıldı: ${(out.length / 1024).toFixed(1)} KB, ${ORDER.length} modül, dış paketler: ${mods.join(', ')}`);
