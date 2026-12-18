/* Navegación tipo microchip: render del "die", zoom entre niveles y panel lateral. */
(() => {
  const { h } = U;
  const VW = 160, VH = 100;               // sistema de coordenadas del die
  const viewport = document.getElementById('viewport');
  const panel = document.getElementById('panel');
  const crumbs = document.getElementById('crumbs');
  const modeSeg = document.getElementById('modeSeg');
  const stageHint = document.getElementById('stageHint');
  const btnUp = document.getElementById('btnUp');

  let route = ['gpt'];
  let mode = 'circuit';
  let busy = false;
  let world = null;

  const N = id => NODES[id];
  const kidsOf = id => { const L = N(id).layout; if (!L) return []; const seen = new Set(); return L.items.filter(it => it.id && NODES[it.id] && !seen.has(it.id) && seen.add(it.id)).map(it => it.id); };
  const isLeaf = id => kidsOf(id).length === 0;
  const hueOf = id => U.HEX[N(id).hue] || U.HEX.misc;

  /* ---------- rutas ---------- */
  function pathTo(target) {
    const q = [['gpt']];
    while (q.length) { const p = q.shift(); const last = p[p.length - 1]; if (last === target) return p; for (const k of kidsOf(last)) if (!p.includes(k)) q.push([...p, k]); }
    return ['gpt'];
  }
  function validRoute(r) {
    if (!r.length || r[0] !== 'gpt') return false;
    for (let i = 1; i < r.length; i++) if (!kidsOf(r[i - 1]).includes(r[i])) return false;
    return true;
  }
  function writeHash() { const s = '#' + route.join('/') + (mode === 'lab' && !isLeaf(cur()) ? '?lab' : ''); if (location.hash !== s) history.replaceState(null, '', s); }
  function readHash() {
    const raw = decodeURIComponent(location.hash.slice(1));
    const [p, q] = raw.split('?');
    const r = (p || 'gpt').split('/').filter(Boolean);
    route = validRoute(r) ? r : (r.length && NODES[r[r.length - 1]] ? pathTo(r[r.length - 1]) : ['gpt']);
    mode = q === 'lab' ? 'lab' : 'circuit';
  }
  const cur = () => route[route.length - 1];

  /* ---------- geometría ---------- */
  function dieBox() {
    const W = viewport.clientWidth, H = viewport.clientHeight;
    const top = 62, pad = 44;
    const aw = W - pad * 2, ah = H - top - pad - 10;
    let w = Math.min(aw, ah * VW / VH); let hh = w * VH / VW;
    return { left: (W - w) / 2, top: top + (ah - hh) / 2, w, h: hh };
  }

  /* ---------- construcción del die ---------- */
  function buildWorld(id, m) {
    U.disconnectAll();
    const node = N(id);
    const w = h('div', { class: 'world' });
    const b = dieBox();
    const die = h('div', { class: 'die', '--hue': hueOf(id) });
    Object.assign(die.style, { left: b.left + 'px', top: b.top + 'px', width: b.w + 'px', height: b.h + 'px', fontSize: (b.w / 100) + 'px' });
    die.append(h('div', { class: 'die-head' },
      h('span', { class: 'notch' }), h('span', { class: 'pn' }, node.part), h('span', { class: 'tt' }, node.title),
      h('span', { class: 'rev' }, `nivel ${route.length - 1}`), h('span', { class: 'led' })));
    const core = h('div', { class: 'die-core' });
    die.append(core);
    const leaf = isLeaf(id);
    if (leaf || m === 'lab') buildLab(core, id);
    else buildCircuit(core, id);
    w.append(die);
    w._die = die;
    return w;
  }

  function buildCircuit(core, id) {
    const L = N(id).layout;
    const byKey = {};
    L.items.forEach((it, i) => { it.k = it.k || it.id || ('i' + i); byKey[it.k] = it; });
    // trazas
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'traces'); svg.setAttribute('viewBox', `0 0 ${VW} ${VH}`); svg.setAttribute('preserveAspectRatio', 'none');
    const mk = (tag, attrs) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
    const cx = it => it.x + it.w / 2, cy = it => it.y + it.h / 2;
    function route2(a, b, how = 'h') {
      if (how === 'h') { const x1 = a.x + a.w, y1 = cy(a), x2 = b.x, y2 = cy(b), mx = (x1 + x2) / 2; return y1 === y2 ? [[x1, y1], [x2, y2]] : [[x1, y1], [mx, y1], [mx, y2], [x2, y2]]; }
      if (how === 'hl') { const x1 = a.x, y1 = cy(a), x2 = b.x + b.w, y2 = cy(b), mx = (x1 + x2) / 2; return y1 === y2 ? [[x1, y1], [x2, y2]] : [[x1, y1], [mx, y1], [mx, y2], [x2, y2]]; }
      if (how === 'v') { const x1 = cx(a), y1 = a.y + a.h, x2 = cx(b), y2 = b.y, my = (y1 + y2) / 2; return x1 === x2 ? [[x1, y1], [x2, y2]] : [[x1, y1], [x1, my], [x2, my], [x2, y2]]; }
      if (how === 'vu') { const x1 = cx(a), y1 = a.y, x2 = cx(b), y2 = b.y + b.h, my = (y1 + y2) / 2; return x1 === x2 ? [[x1, y1], [x2, y2]] : [[x1, y1], [x1, my], [x2, my], [x2, y2]]; }
    }
    (L.links || []).forEach((ln, i) => {
      let pts, cls = '';
      if (Array.isArray(ln)) pts = route2(byKey[ln[0]], byKey[ln[1]], ln[2] || 'h');
      else { pts = ln.path; cls = ln.cls || ''; }
      const d = 'M' + pts.map(p => p.join(',')).join(' L');
      svg.append(mk('path', { d, class: 'trace ' + cls }));
      const p = mk('path', { d, class: 'pulse ' + cls }); p.style.animationDelay = (-(i * 0.37) % 2.6) + 's'; svg.append(p);
      svg.append(mk('circle', { cx: pts[0][0], cy: pts[0][1], r: .7, class: 'via' }));
    });
    core.append(svg);
    // anotaciones
    (L.annos || []).forEach(a => core.append(h('div', { class: 'anno ' + (a.cls || ''), style: { left: (a.x / VW * 100) + '%', top: (a.y / VH * 100) + '%' } }, a.t)));
    // componentes
    L.items.forEach(it => {
      const pos = { left: (it.x / VW * 100) + '%', top: (it.y / VH * 100) + '%', width: (it.w / VW * 100) + '%', height: (it.h / VH * 100) + '%' };
      const kn = it.id && NODES[it.id] ? N(it.id) : null;
      let e;
      if (it.kind === 'io') {
        e = h('div', { class: 'item io' + (kn ? ' link' : ''), style: pos }, h('div', { class: 'lb' }, it.label), it.sub ? h('div', { class: 'sb' }, it.sub) : null);
      } else if (it.kind === 'sum') {
        e = h('div', { class: 'item sum' + (kn ? ' link' : ''), style: pos, title: kn ? kn.title : '' }, it.label || '+');
      } else {
        const nk = kidsOf(it.id).length;
        e = h('div', { class: 'item chip' + (it.big ? ' big' : '') + (it.stack ? ' stack' : ''), style: pos, '--hue': hueOf(it.id), tabindex: 0, role: 'button', 'aria-label': kn.title },
          h('span', { class: 'stripe' }), h('span', { class: 'dot' }),
          h('div', { class: 'pn' }, it.part || kn.part),
          h('div', { class: 'lb' }, it.label || kn.short || kn.title),
          (it.sub ?? kn.sub) ? h('div', { class: 'sb' }, it.sub ?? kn.sub) : null,
          h('span', { class: 'badge' }, nk ? `▣ ${nk}` : '⚗'),
          it.stack ? h('span', { class: 'mult' }, '×12') : null);
        e.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); zoomIn(it.id, e); } });
      }
      if (kn) { e.dataset.id = it.id; e.addEventListener('click', () => zoomIn(it.id, e)); }
      core.append(e);
    });
  }

  function buildLab(core, id) {
    const node = N(id);
    const lab = h('div', { class: 'lab' });
    if (node.labIntro) lab.append(h('p', { class: 'lab-intro', html: node.labIntro }));
    const host = h('div', { class: 'fadein' });
    lab.append(host);
    core.append(lab);
    const fn = W[node.widget];
    const ctx = { go: jump, id };
    if (fn) { try { fn(host, ctx, node.widgetOpts || {}); } catch (err) { console.error(err); host.append(h('pre', null, String(err.stack))); } }
    if (isLeaf(id)) core.append(h('div', { class: 'leaf-note' }, 'componente básico · Esc para subir'));
  }

  /* ---------- transiciones ---------- */
  function zoomTransformFor(el) {
    const sr = viewport.getBoundingClientRect(), er = el.getBoundingClientRect();
    const s = Math.min(sr.width * 0.88 / er.width, (sr.height - 40) * 0.88 / er.height);
    const cx = er.left + er.width / 2 - sr.left, cy = er.top + er.height / 2 - sr.top;
    return { s, tx: sr.width / 2 - cx * s, ty: (sr.height + 40) / 2 - cy * s };
  }
  const T = 'transform .75s cubic-bezier(.65,.02,.28,1), opacity .6s ease';

  function mount(newWorld, { from } = {}) {
    const old = world; world = newWorld;
    viewport.append(newWorld);
    if (from === 'in') {
      newWorld.style.opacity = 0; newWorld.style.transform = 'scale(.82)';
      newWorld.style.transformOrigin = '50% 55%';
      requestAnimationFrame(() => requestAnimationFrame(() => { newWorld.style.transition = 'transform .5s cubic-bezier(.2,.8,.3,1), opacity .4s'; newWorld.style.transform = 'none'; newWorld.style.opacity = 1; }));
    } else if (from === 'fade') {
      newWorld.style.opacity = 0;
      requestAnimationFrame(() => requestAnimationFrame(() => { newWorld.style.transition = 'opacity .35s'; newWorld.style.opacity = 1; }));
    }
    if (old) old.remove();
  }

  function zoomIn(childId, el) {
    if (busy) return; busy = true;
    const { s, tx, ty } = zoomTransformFor(el);
    el.classList.add('zoom-target');
    world._die.classList.add('zooming');
    world.style.transition = T;
    world.style.transform = `translate(${tx}px,${ty}px) scale(${s})`;
    setTimeout(() => {
      world.style.opacity = 0;
      route.push(childId); mode = 'circuit';
      mount(buildWorld(childId, mode), { from: 'in' });
      afterNav();
      setTimeout(() => busy = false, 450);
    }, 720);
  }

  function zoomOutTo(idx) {
    if (busy || idx >= route.length - 1) return; busy = true;
    const fromId = route[idx + 1];
    route = route.slice(0, idx + 1); mode = 'circuit';
    const old = world;
    old.style.transition = 'transform .5s ease, opacity .4s ease'; old.style.transformOrigin = '50% 55%';
    old.style.transform = 'scale(.7)'; old.style.opacity = 0;
    const nw = buildWorld(cur(), mode);
    viewport.append(nw);
    const target = nw.querySelector(`[data-id="${fromId}"]`);
    if (target) {
      const { s, tx, ty } = zoomTransformFor(target);
      target.classList.add('zoom-target'); nw._die.classList.add('zooming');
      nw.style.transform = `translate(${tx}px,${ty}px) scale(${s})`; nw.style.opacity = 0;
      requestAnimationFrame(() => requestAnimationFrame(() => {
        nw.style.transition = T; nw.style.transform = 'none'; nw.style.opacity = 1;
        nw._die.classList.remove('zooming'); target.classList.remove('zoom-target');
      }));
    }
    setTimeout(() => { old.remove(); world = nw; busy = false; }, 760);
    world = nw;
    afterNav();
  }

  function jump(id) {
    if (busy) return;
    const i = route.indexOf(id);
    if (i >= 0 && i < route.length - 1) return zoomOutTo(i);
    const kids = kidsOf(cur());
    if (kids.includes(id) && mode === 'circuit') { const el = world.querySelector(`[data-id="${id}"]`); if (el) return zoomIn(id, el); }
    route = pathTo(id); mode = 'circuit';
    mount(buildWorld(cur(), mode), { from: 'in' });
    afterNav();
  }

  function setMode(m) {
    if (isLeaf(cur())) m = 'lab';
    if (m === mode && world) return;
    mode = m;
    mount(buildWorld(cur(), mode), { from: 'fade' });
    afterNav(false);
  }

  /* ---------- panel, ruta, controles ---------- */
  function afterNav(panelToo = true) {
    writeHash();
    renderCrumbs();
    const leaf = isLeaf(cur());
    const bs = modeSeg.querySelectorAll('button');
    bs[0].disabled = leaf; bs[0].classList.toggle('on', !leaf && mode === 'circuit'); bs[1].classList.toggle('on', leaf || mode === 'lab');
    btnUp.disabled = route.length === 1;
    stageHint.textContent = leaf ? 'componente sin subniveles · todo el die es laboratorio' :
      mode === 'circuit' ? 'click en un chip para hacer zoom · ⚗ = interactivo · ▣ n = submódulos' : 'laboratorio del módulo completo';
    if (panelToo) renderPanel(cur());
  }

  function renderCrumbs() {
    crumbs.innerHTML = '';
    route.forEach((id, i) => {
      if (i) crumbs.append(h('span', { class: 'sep' }, '›'));
      crumbs.append(h('button', { class: i === route.length - 1 ? 'cur' : '', onclick: () => zoomOutTo(i) }, N(id).short || N(id).title));
    });
    crumbs.scrollLeft = crumbs.scrollWidth;
  }

  function renderPanel(id) {
    const n = N(id);
    panel.innerHTML = '';
    panel.style.setProperty('--hue', hueOf(id));
    panel.scrollTop = 0;
    const leaf = isLeaf(id);
    panel.append(h('div', { class: 'p-eyebrow' }, h('span', { class: 'led' }), h('span', { class: 'pn' }, n.part), h('span', { class: 'lvl' }, `nivel ${route.length - 1}`)));
    panel.append(h('h1', null, n.title));
    if (n.tagline) panel.append(h('p', { class: 'p-tag', html: n.tagline }));
    if (!leaf) panel.append(h('button', { class: 'lab-cta', onclick: () => setMode(mode === 'lab' ? 'circuit' : 'lab') },
      h('span', { class: 'ic' }, '⚗'), h('span', { class: 'tx', html: `<b>Laboratorio de este módulo.</b> ${n.labHint || 'Abre la versión interactiva en el die.'}` })));
    const sec = (title, ...kids) => panel.append(h('div', { class: 'p-sec' }, h('h3', null, title), ...kids));
    if (n.purpose) sec('Para qué sirve', h('div', { html: n.purpose }));
    const kids = kidsOf(id);
    if (kids.length) {
      sec('De qué se compone', h('div', { class: 'kids' }, kids.map(k => {
        const kn = N(k);
        return h('button', { class: 'kid', '--khue': hueOf(k), onclick: () => jump(k) },
          h('span', { class: 'kdot' }), h('span', null, h('div', { class: 'kt' }, kn.title), h('div', { class: 'kd', html: kn.tagline || '' })),
          h('span', { class: 'kgo' }, kidsOf(k).length ? '▣ zoom' : '⚗ zoom'));
      })));
    }
    if (n.how) sec('Cómo funciona', h('div', { html: n.how }));
    if (n.shapes) sec('Formas de los tensores', h('table', { class: 'shapes' }, n.shapes.map(([a, b]) => h('tr', null, h('td', { html: a }), h('td', { html: b })))));
    if (n.params) sec('Parámetros', h('div', { html: n.params }));
    if (n.code) { const pre = h('pre', { class: 'code' }); pre.innerHTML = U.highlightPy(n.code.trim()); sec('Código (PyTorch)', pre); }
    if (n.keys) sec('Para recordar', h('ul', null, n.keys.map(k => h('li', { html: k }))));
    if (n.related) sec('Relacionado', h('div', { class: 'related' }, n.related.filter(r => NODES[r]).map(r => h('button', { onclick: () => jump(r) }, N(r).title))));
  }

  /* ---------- índice ---------- */
  const overlay = document.getElementById('indexOverlay');
  function renderIndex() {
    const tree = document.getElementById('indexTree'); tree.innerHTML = '';
    const walk = (id, path, depth) => {
      const kn = N(id);
      const li = h('li', null, h('button', { '--khue': hueOf(id), onclick: () => { overlay.hidden = true; route = path; mode = 'circuit'; mount(buildWorld(cur(), mode), { from: 'in' }); afterNav(); } },
        h('span', { class: 'tdot' }), h('span', { class: 'tp' }, kn.part), kn.title));
      const ks = kidsOf(id);
      if (ks.length && depth < 6) { const ul = h('ul', { class: 'tree' }); ks.forEach(k => ul.append(walk(k, [...path, k], depth + 1))); li.append(ul); }
      return li;
    };
    const ul = h('ul', { class: 'tree root' }); ul.append(walk('gpt', ['gpt'], 0)); tree.append(ul);
  }
  document.getElementById('btnIndex').onclick = () => { renderIndex(); overlay.hidden = false; };
  document.getElementById('indexClose').onclick = () => overlay.hidden = true;
  overlay.addEventListener('click', e => { if (e.target === overlay) overlay.hidden = true; });

  btnUp.onclick = () => zoomOutTo(route.length - 2);
  modeSeg.querySelectorAll('button').forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)));
  document.addEventListener('keydown', e => {
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    if (e.key === 'Escape') { if (!overlay.hidden) overlay.hidden = true; else if (route.length > 1) zoomOutTo(route.length - 2); }
    if (e.key === 'i' || e.key === 'I') { renderIndex(); overlay.hidden = !overlay.hidden; }
    if (e.key === 'l' || e.key === 'L') setMode(mode === 'lab' ? 'circuit' : 'lab');
  });
  let rt;
  window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { if (!busy) { mount(buildWorld(cur(), mode)); } }, 150); });
  window.addEventListener('hashchange', () => { if (busy) return; const before = route.join('/') + mode; readHash(); if (route.join('/') + mode !== before) { mount(buildWorld(cur(), mode), { from: 'fade' }); afterNav(); } });

  readHash();
  if (isLeaf(cur())) mode = 'lab';
  mount(buildWorld(cur(), mode), { from: 'fade' });
  afterNav();
  window.APP = { jump, get route() { return route; } };
})();
