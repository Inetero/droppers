// Sincroniza el catálogo de newyorkstore.com.py → data/products.json
// Uso: node scripts/sync.mjs            (todo el catálogo)
//      node scripts/sync.mjs --limit 50 (prueba rápida)
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { parseListing, parseProduct } from './parser.js';

const ROOT = new URL('..', import.meta.url);
const BASE = 'https://www.newyorkstore.com.py';
const cfg = JSON.parse(await readFile(new URL('config.json', ROOT), 'utf8'));
const OUT = new URL('data/products.json', ROOT);

const args = process.argv.slice(2);
const LIMIT = args.includes('--limit') ? +args[args.indexOf('--limit') + 1] : Infinity;
const CONC = cfg.concurrencia || 4;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const HEADERS = {
  'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'accept-language': 'es-PY,es;q=0.9',
};

async function get(url, tries = 3) {
  for (let i = 1; i <= tries; i++) {
    try {
      const r = await fetch(url, { headers: HEADERS });
      if (r.ok) return await r.text();
      console.warn(`  HTTP ${r.status} en ${url}`);
      if (r.status === 404) return null;
    } catch (e) { if (i === tries) console.warn('  falló', url, e.message); }
    await sleep(1500 * i);
  }
  return null;
}

// ---------- 1. Cotización del dólar ----------
let previous = null;
try { previous = JSON.parse(await readFile(OUT, 'utf8')); } catch {}

async function dolar() {
  if (cfg.dolar === 'fijo') return { tipo: 'fijo', valor: cfg.dolarFijo };
  try {
    const r = await fetch(`https://dolarapi.com/v1/dolares/${cfg.dolar}`);
    const j = await r.json();
    if (j.venta > 0) return { tipo: cfg.dolar, valor: j.venta };
  } catch {}
  if (previous?.dolar?.valor) { console.warn('No se pudo leer el dólar, uso el anterior'); return previous.dolar; }
  throw new Error('Sin cotización del dólar: definí "dolar": "fijo" y "dolarFijo" en config.json');
}
const usdArs = await dolar();
console.log(`Dólar ${usdArs.tipo}: $${usdArs.valor}`);

// ---------- 2. Recorrer el listado completo ----------
const paths = new Set();
for (let page = 1; page <= (cfg.maxPaginas || 400); page++) {
  const html = await get(`${BASE}/CategoriaId_0,${page},destaque.html`);
  const found = html ? parseListing(html) : [];
  if (page === 1) console.log(`  página 1: ${html ? html.length : 0} bytes, ${found.length} productos`);
  if (page === 1 && !found.length && html) console.log(html.slice(0, 600));
  const before = paths.size;
  found.forEach((p) => paths.add(p));
  if (paths.size === before) break; // página vacía o repetida = fin
  if (page % 20 === 0) console.log(`  listado: página ${page}, ${paths.size} productos`);
  if (paths.size >= LIMIT) break;
  await sleep(150);
}
const list = [...paths].slice(0, LIMIT);
console.log(`Productos encontrados: ${list.length}`);

// ---------- 3. Leer cada producto ----------
const raw = [];
let done = 0;
async function worker() {
  while (list.length) {
    const path = list.shift();
    const html = await get(BASE + path);
    const p = html && parseProduct(html, path);
    if (p) raw.push(p);
    if (++done % 200 === 0) console.log(`  productos leídos: ${done}`);
    await sleep(120);
  }
}
await Promise.all(Array.from({ length: CONC }, worker));

// ---------- 4. Precios en pesos ----------
const ratios = raw.filter((p) => p.usd && p.pyg).map((p) => p.pyg / p.usd).sort((a, b) => a - b);
const pygPorUsd = ratios[Math.floor(ratios.length / 2)] || 6450;
const R = cfg.redondeo || 100;
const toArs = (usd) => Math.ceil((usd * usdArs.valor * (1 + cfg.recargo)) / R) * R;

const products = raw
  .filter((p) => p.sizes.length && p.images.length)
  .map((p) => {
    const usd = p.usd || p.pyg / pygPorUsd;
    const usdOld = p.pygOld ? usd * (p.pygOld / p.pyg) : null;
    return {
      id: p.id,
      sku: p.sku,
      n: p.name,
      c: p.category,
      s: p.subcategory,
      ars: toArs(usd),
      old: usdOld ? toArs(usdOld) : null,
      t: p.sizes.map((x) => [x.label, x.stock]),
      st: p.stock,
      img: p.images,
      d: p.description || '',
    };
  });

// ---------- 5. Guardar (con freno de seguridad) ----------
const prevCount = previous?.products?.length || 0;
if (LIMIT === Infinity && prevCount && products.length < prevCount * 0.5) {
  console.error(`Solo ${products.length} productos (antes ${prevCount}). Parece un error del sitio: no se actualiza.`);
  process.exit(1);
}

await mkdir(new URL('data/', ROOT), { recursive: true });
await writeFile(OUT, JSON.stringify({
  actualizado: new Date().toISOString(),
  dolar: usdArs,
  recargo: cfg.recargo,
  total: products.length,
  products,
}));
console.log(`Listo: ${products.length} productos con stock guardados (de ${raw.length} leídos).`);
