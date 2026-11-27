// Lector de páginas de newyorkstore.com.py (plataforma eGondola).
// Sin dependencias: funciona igual en Node y en el navegador.

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ',
  Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú', Ntilde: 'Ñ',
  uuml: 'ü', Uuml: 'Ü', iexcl: '¡', iquest: '¿', ordm: 'º', ordf: 'ª', deg: '°' };

// Algunos textos del sitio vienen con doble codificación (CAÃ‘O → CAÑO)
const MOJI = { 'Ã¡': 'á', 'Ã©': 'é', 'Ã³': 'ó', 'Ãº': 'ú', 'Ã±': 'ñ', 'Ã‘': 'Ñ',
  'Ã‰': 'É', 'Ã“': 'Ó', 'Ãš': 'Ú', 'Ã¼': 'ü', 'Âº': 'º', 'Â°': '°' };
const MOJI_RE = new RegExp(Object.keys(MOJI).join('|'), 'g');

export function decode(s = '') {
  return s
    .replace(MOJI_RE, (m) => MOJI[m])
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENT[n] ?? m)
    .replace(/\s+/g, ' ')
    .trim();
}

const num = (s) => (s == null ? null : Number(String(s).replace(/\./g, '').replace(',', '.')));

/** URLs de productos de una página de listado */
export function parseListing(html) {
  const urls = new Set();
  for (const m of html.matchAll(/href="(\/ProductoId_\d+[^"?#]*)"/g)) urls.add(m[1]);
  return [...urls];
}

/** Datos de una página de producto */
export function parseProduct(html, path) {
  const idm = path.match(/ProductoId_(\d+)/);
  if (!idm) return null;
  const id = idm[1];

  // Solo el bloque principal (evita los "productos relacionados")
  const start = html.indexOf('product-details');
  const main = start >= 0 ? html.slice(start) : html;

  const name = decode((main.match(/<h1 class="product-title">([^<]+)/) || [])[1]);
  if (!name) return null;
  const sku = decode((main.match(/product-cod">\s*<strong>[^<]*<\/strong>\s*([^<]+)/) || [])[1]);

  const pyg = num((html.match(/property="product:price:amount" content="(\d+)"/) || [])[1]);
  const pricing = (main.match(/arraytxtvalor\[0\] = "([\s\S]*?)";/) || [])[1]
    || (main.match(/altera_valor_produto\("([\s\S]*?)"\s*,\s*\d+\s*\)/) || [])[1] || '';
  const pygOld = num((pricing.match(/product-price-old[^G]*Gs\. ([\d.]+)/) || [])[1]);
  const pygNow = num((pricing.match(/product-price-promo[^G]*Gs\. ([\d.]+)/) || [])[1]) || pyg;
  const usdM = pricing.match(/USD ([\d.]+)/);
  const usd = usdM ? parseFloat(usdM[1]) : null;

  // Primer parámetro (normalmente "Cor", a veces "Tamanho")
  const firstParam = [...main.matchAll(/<li\s+class="([^"]*)"[^>]*>\s*<a[^>]*setopcproduto\('\d+','([^']*)','([^']*)'/g)]
    .map((m) => ({ cls: m[1], param: m[2], label: decode(m[3]) }));

  // Talles con stock exacto (segundo parámetro)
  const stockByIdx = {};
  for (const m of main.matchAll(/arrayestoques\[(\d+)\] = '(-?\d+)'/g)) stockByIdx[m[1]] = +m[2];
  const sizes = [];
  for (const m of main.matchAll(/setaopcproduto\('(\d+)','([^']*)',arraytxtvalor\[(\d+)\],arrayestoques\[(\d+)\]\)/g)) {
    const stock = stockByIdx[m[4]] ?? 0;
    if (stock > 0) sizes.push({ id: m[1], label: decode(m[2]), stock });
  }

  let colors = firstParam.map((f) => f.label);
  // Si el primer parámetro son talles, la página solo marca cuáles no hay (sin cantidades)
  if (!sizes.length && firstParam.length && /tama|talle|size/i.test(firstParam[0].param)) {
    for (const f of firstParam) if (!/not-avaible|not-available/.test(f.cls)) sizes.push({ id: f.label, label: f.label.toUpperCase(), stock: null });
    colors = [];
  }

  // Imágenes grandes de la galería del producto
  const gallery = html.slice(0, start >= 0 ? start : html.length);
  const imgs = [...new Set([...gallery.matchAll(/https:\/\/assets-newyorkstore\.egondola\.app\/v1\/(pro_\d+)_e\.jpg/g)].map((m) => m[1]))];

  // Categoría desde la URL: /ProductoId_x,y/Ropas/Remeras/NOMBRE.html
  const FIX = { Nios: 'Niños', Nias: 'Niñas' };
  const segs = path.split('/').filter(Boolean).slice(1, -1)
    .map((s) => s.replace(/-+/g, ' ').trim()).map((s) => FIX[s] || s);

  const desc = decode((html.match(/<meta name="description" content="([^"]*)"/) || [])[1])
    .replace(/\s*-?\s*\(C[óo]digo del producto:[^)]*\)\s*/i, '')
    .replace(/^[\s-]+/, '');
  const available = /product:availability" content="instock"/.test(html);

  return {
    id, sku, name,
    category: segs[0] || 'Otros',
    subcategory: segs[1] || '',
    pyg: pygNow, pygOld: pygOld && pygOld > pygNow ? pygOld : null, usd,
    colors, sizes,
    stock: sizes.some((s) => s.stock == null) ? null : sizes.reduce((a, s) => a + s.stock, 0),
    images: imgs,
    description: desc,
    source: 'https://www.newyorkstore.com.py' + path,
    available,
  };
}
