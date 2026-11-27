(async () => {
  const IMG = (id, s) => `https://assets-newyorkstore.egondola.app/v1/${id}_${s}.jpg`;
  const $ = (id) => document.getElementById(id);
  const money = (n) => '$' + n.toLocaleString('es-AR');
  const off = (p) => (p.old ? Math.round((1 - p.ars / p.old) * 100) : 0);

  const cfg = window.__CONFIG__ || (await fetch('config.json').then((r) => r.json()));
  const data = window.__DATA__ || (await fetch('data/products.json', { cache: 'no-cache' }).then((r) => r.json()));
  const all = data.products;

  // ---------- Textos ----------
  const KEEP = new Set(['NY', 'NBA', 'NFL', 'MLB', 'MLS', 'FIFA', 'DC', 'II', 'III', 'UV', 'USA', 'NYC', 'LA', 'TP', 'FZ', 'PTR', 'RPL', 'SE', 'OG', 'XL', 'XXL']);
  const title = (s) => s.toLowerCase().replace(/[^\s/-]+/g, (w) =>
    KEEP.has(w.toUpperCase()) || /\d/.test(w) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1));
  const sizeLabel = (t) => t.replace(/^(\d+)\/5$/, '$1½').replace(/^(\d+),5$/, '$1½');
  const ORDER = ['PP', 'XS', 'P', 'S', 'M', 'G', 'L', 'GG', 'XL', 'XG', '2GG', 'XXL', '3GG', 'XXXL', 'UNICO', 'U'];
  const sizeKey = (t) => {
    if (/^\d+(?:[.,/]5)?$/.test(t)) return parseFloat(t.replace(/[,/]5$/, '.5'));
    const i = ORDER.indexOf(t.toUpperCase());
    return 1000 + (i < 0 ? 99 : i);
  };
  const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  all.forEach((p) => {
    p.t.sort((a, b) => sizeKey(a[0]) - sizeKey(b[0]));
    p.title = title(p.n);
    p.q = norm(p.n + ' ' + p.sku + ' ' + p.c + ' ' + p.s);
  });

  document.title = `${cfg.tienda} · Catálogo`;
  $('logo').textContent = cfg.tienda;
  $('heroSub').textContent = `${cfg.eslogan} · ${all.length.toLocaleString('es-AR')} productos en stock`;
  $('envio').textContent = cfg.textoEnvio;
  const upd = new Date(data.actualizado);
  $('upd').textContent = all.length ? `Precios y stock actualizados el ${upd.toLocaleDateString('es-AR')} a las ${upd.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })} hs.` : 'Cargando catálogo por primera vez…';
  const wa = (msg) => `https://wa.me/${cfg.whatsapp}?text=${encodeURIComponent(msg)}`;
  $('waTop').href = wa(`Hola! Vi el catálogo de ${cfg.tienda} y quería consultar.`);

  // ---------- Estado ----------
  const st = { cat: '', sub: '', q: '', talle: '', orden: 'rel', shown: 36 };
  const cats = [...new Set(all.map((p) => p.c))];

  $('cats').innerHTML = ['', ...cats].map((c) => `<button data-c="${c}">${c || 'Todo'}</button>`).join('');
  $('cats').onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    Object.assign(st, { cat: b.dataset.c, sub: '', talle: '', shown: 36 });
    render();
  };
  $('subcats').onclick = (e) => {
    const b = e.target.closest('button'); if (!b) return;
    st.sub = st.sub === b.dataset.s ? '' : b.dataset.s; st.shown = 36; render();
  };
  let tq;
  $('q').oninput = (e) => { clearTimeout(tq); tq = setTimeout(() => { st.q = e.target.value; st.shown = 36; render(); }, 150); };
  $('talle').onchange = (e) => { st.talle = e.target.value; st.shown = 36; render(); };
  $('orden').onchange = (e) => { st.orden = e.target.value; render(); };
  $('more').onclick = () => { st.shown += 36; render(true); };
  $('logo').onclick = (e) => { e.preventDefault(); Object.assign(st, { cat: '', sub: '', q: '', talle: '', shown: 36 }); $('q').value = ''; render(); scrollTo({ top: 0 }); };

  function filtered() {
    const words = norm(st.q).split(/\s+/).filter(Boolean);
    let r = all.filter((p) =>
      (!st.cat || p.c === st.cat) && (!st.sub || p.s === st.sub) &&
      (!st.talle || p.t.some((t) => sizeLabel(t[0]) === st.talle)) &&
      words.every((w) => p.q.includes(w)));
    if (st.orden === 'asc') r = r.slice().sort((a, b) => a.ars - b.ars);
    if (st.orden === 'desc') r = r.slice().sort((a, b) => b.ars - a.ars);
    if (st.orden === 'off') r = r.slice().sort((a, b) => off(b) - off(a));
    return r;
  }

  function card(p) {
    const o = off(p);
    const low = p.st != null && p.st <= 2;
    const sizes = p.t.slice(0, 6).map((t) => `<span>${sizeLabel(t[0])}</span>`).join('') + (p.t.length > 6 ? `<span>+${p.t.length - 6}</span>` : '');
    const b = p.img[1] ? `<img class="b" loading="lazy" src="${IMG(p.img[1], 'm')}" alt="">` : '';
    return `<article class="card" data-id="${p.id}">
      <div class="ph">${o ? `<span class="tag">-${o}%</span>` : ''}${low ? `<span class="tag low">${p.st === 1 ? 'Último' : 'Últimos 2'}</span>` : ''}
        <img class="a${b ? ' has-b' : ''}" loading="lazy" src="${IMG(p.img[0], 'm')}" alt="${p.title}">${b}</div>
      <div class="body"><h3>${p.title}</h3><div class="mini">${sizes}</div>
        <div class="pr"><b>${money(p.ars)}</b>${p.old ? `<s>${money(p.old)}</s>` : ''}</div></div>
    </article>`;
  }

  function render(append) {
    [...$('cats').children].forEach((b) => b.classList.toggle('on', b.dataset.c === st.cat));
    const subs = st.cat ? [...new Set(all.filter((p) => p.c === st.cat && p.s).map((p) => p.s))].sort() : [];
    $('subcats').innerHTML = subs.map((s) => `<button data-s="${s}" class="${s === st.sub ? 'on' : ''}">${s}</button>`).join('');

    const base = all.filter((p) => (!st.cat || p.c === st.cat) && (!st.sub || p.s === st.sub));
    const talles = [...new Set(base.flatMap((p) => p.t.map((t) => t[0])))].sort((a, b) => sizeKey(a) - sizeKey(b)).map(sizeLabel);
    $('talle').innerHTML = '<option value="">Todos los talles</option>' + [...new Set(talles)].map((t) => `<option ${t === st.talle ? 'selected' : ''}>${t}</option>`).join('');

    const r = filtered();
    $('count').textContent = `${r.length.toLocaleString('es-AR')} producto${r.length === 1 ? '' : 's'}`;
    $('hero').hidden = !!(st.cat || st.q);
    if (append) $('grid').insertAdjacentHTML('beforeend', r.slice(st.shown - 36, st.shown).map(card).join(''));
    else $('grid').innerHTML = r.slice(0, st.shown).map(card).join('');
    $('more').hidden = r.length <= st.shown;
    $('empty').hidden = r.length > 0;
  }

  // ---------- Detalle ----------
  const dlg = $('dlg');
  $('grid').onclick = (e) => { const c = e.target.closest('.card'); if (c) open(c.dataset.id); };
  $('close').onclick = () => dlg.close();
  dlg.onclick = (e) => { if (e.target === dlg) dlg.close(); };
  dlg.onclose = () => { if (location.hash) history.replaceState(null, '', location.pathname + location.search); };

  function open(id) {
    const p = all.find((x) => x.id === id); if (!p) return;
    history.replaceState(null, '', '#p' + p.id);
    let sel = p.t.length === 1 ? 0 : -1;
    const setImg = (i) => {
      $('dImg').src = IMG(p.img[i], 'e'); $('dImg').alt = p.title;
      [...$('dThumbs').children].forEach((t, j) => t.classList.toggle('on', i === j));
    };
    $('dThumbs').innerHTML = p.img.length > 1 ? p.img.map((im) => `<img src="${IMG(im, 'm')}" alt="">`).join('') : '';
    $('dThumbs').onclick = (e) => { const i = [...$('dThumbs').children].indexOf(e.target); if (i >= 0) setImg(i); };
    setImg(0);
    $('dCat').textContent = [p.c, p.s].filter(Boolean).join(' · ');
    $('dName').textContent = p.title;
    $('dSku').textContent = 'Cód. ' + p.sku.toUpperCase();
    $('dPrice').textContent = money(p.ars);
    $('dOld').textContent = p.old ? money(p.old) : '';
    $('dOff').textContent = off(p) ? `-${off(p)}%` : '';
    $('dDesc').textContent = p.d && !/^[\w-]+$/.test(p.d) ? p.d : '';

    const draw = () => {
      $('dSizes').innerHTML = p.t.map((t, i) =>
        `<button data-i="${i}" class="${i === sel ? 'on' : ''}">${sizeLabel(t[0])}${t[1] != null ? `<small>${t[1] === 1 ? 'queda 1' : `quedan ${t[1]}`}</small>` : ''}</button>`).join('');
      const t = p.t[sel];
      $('dStock').textContent = t ? (t[1] != null ? `Talle ${sizeLabel(t[0])}: ${t[1] === 1 ? 'última unidad' : `${t[1]} unidades disponibles`}` : `Talle ${sizeLabel(t[0])} disponible`) : 'Seleccioná un talle para pedir.';
      const a = $('dWa');
      a.setAttribute('aria-disabled', t ? 'false' : 'true');
      a.href = t ? wa(`Hola! Quiero pedir:\n${p.title}\nCód. ${p.sku.toUpperCase()} (ref ${p.id})\nTalle: ${sizeLabel(t[0])}\nPrecio: ${money(p.ars)}\n¿Está disponible?`) : '#';
    };
    $('dSizes').onclick = (e) => { const b = e.target.closest('button'); if (b) { sel = +b.dataset.i; draw(); } };
    draw();
    if (!dlg.open) dlg.showModal();
    dlg.querySelector('.info').scrollTop = 0;
  }

  render();
  const h = location.hash.match(/^#p(\d+)/);
  if (h) open(h[1]);
})();
