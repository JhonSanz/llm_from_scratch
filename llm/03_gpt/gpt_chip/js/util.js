/* Utilidades compartidas: DOM, números aleatorios con semilla, matemáticas y controles. */
const U = (() => {
  function h(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    if (attrs) for (const k in attrs) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
      else if (k === 'html') e.innerHTML = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k.startsWith('--')) e.style.setProperty(k, v);
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c));
    return e;
  }

  function rng(seed) {
    let a = seed >>> 0;
    const r = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    r.normal = () => { let u = 0, v = 0; while (u === 0) u = r(); v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
    r.uniform = (lo, hi) => lo + (hi - lo) * r();
    return r;
  }
  function hashStr(s) { let x = 2166136261; for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); } return x >>> 0; }
  const randVec = (n, r, s = 1) => Array.from({ length: n }, () => r.normal() * s);
  const randMat = (rows, cols, r, s = 1) => Array.from({ length: rows }, () => randVec(cols, r, s));

  const sum = a => a.reduce((x, y) => x + y, 0);
  const mean = a => sum(a) / a.length;
  const variance = (a, unbiased = false) => { const m = mean(a); return sum(a.map(x => (x - m) ** 2)) / (a.length - (unbiased ? 1 : 0)); };
  const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
  const norm = a => Math.sqrt(dot(a, a));
  const cos = (a, b) => dot(a, b) / (norm(a) * norm(b) + 1e-12);
  const matVec = (M, v) => M.map(row => dot(row, v));           // M: [out][in]
  const vecMat = (v, M) => M[0].map((_, j) => { let s = 0; for (let i = 0; i < v.length; i++) s += v[i] * M[i][j]; return s; }); // M: [in][out]
  const matMul = (A, B) => A.map(r => vecMat(r, B));
  const transpose = M => M[0].map((_, j) => M.map(r => r[j]));
  function softmax(z, T = 1) {
    const m = Math.max(...z.filter(Number.isFinite));
    const e = z.map(x => Number.isFinite(x) ? Math.exp((x - m) / T) : 0);
    const s = sum(e); return e.map(x => x / s);
  }
  function erf(x) { // Abramowitz-Stegun 7.1.26, error < 1.5e-7
    const s = Math.sign(x); x = Math.abs(x);
    const t = 1 / (1 + 0.3275911 * x);
    const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
    return s * y;
  }
  const Phi = x => 0.5 * (1 + erf(x / Math.SQRT2));
  const geluExact = x => x * Phi(x);
  const geluTanh = x => 0.5 * x * (1 + Math.tanh(Math.sqrt(2 / Math.PI) * (x + 0.044715 * x ** 3)));
  const relu = x => Math.max(0, x);
  const sigmoid = x => 1 / (1 + Math.exp(-x));
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, t) => a + (b - a) * t;

  const fmt = (x, d = 2) => {
    if (x === -Infinity) return '−∞'; if (x === Infinity) return '∞'; if (Number.isNaN(x)) return 'NaN';
    const s = x.toFixed(d); return s.replace('-', '−');
  };
  const fmtInt = n => Math.round(n).toLocaleString('es-CO');
  const fmtBig = n => n >= 1e9 ? (n / 1e9).toFixed(2) + ' B' : n >= 1e6 ? (n / 1e6).toFixed(1) + ' M' : n >= 1e3 ? (n / 1e3).toFixed(1) + ' K' : String(n);

  // Escala divergente: negativo azul, cero oscuro, positivo naranja
  function divColor(v, maxAbs = 1) {
    const t = clamp(v / (maxAbs || 1), -1, 1);
    const base = [14, 26, 24];
    const pos = [255, 159, 67], neg = [72, 160, 255];
    const tgt = t >= 0 ? pos : neg, a = Math.abs(t) ** 0.8;
    const c = base.map((b, i) => Math.round(lerp(b, tgt[i], a)));
    return `rgb(${c[0]},${c[1]},${c[2]})`;
  }
  // Escala secuencial para pesos 0..1
  function seqColor(v, max = 1, hue = [62, 240, 208]) {
    const t = clamp(v / (max || 1), 0, 1) ** 0.75;
    const base = [10, 22, 20];
    const c = base.map((b, i) => Math.round(lerp(b, hue[i], t)));
    return `rgb(${c[0]},${c[1]},${c[2]})`;
  }
  const HEX = { embed: '#a78bfa', attn: '#f5b14c', norm: '#5cc8ff', ff: '#ff7a9c', io: '#9be564', out: '#3ef0d0', misc: '#c0c8c6', res: '#ffd166' };
  const PALETTE = ['#3ef0d0', '#f5b14c', '#a78bfa', '#ff7a9c', '#5cc8ff', '#9be564', '#ffd166', '#ff9f43', '#7bdff2', '#f78fb3', '#c3aed6', '#b8e994'];

  /* ---------- controles ---------- */
  function slider({ label, min, max, step = 1, value, fmt: f = v => v, oninput, width }) {
    const v = h('span', { class: 'v' }, f(value));
    const inp = h('input', { type: 'range', min, max, step, value });
    if (width) inp.style.width = width + 'px';
    inp.addEventListener('input', () => { const x = parseFloat(inp.value); v.textContent = f(x); oninput && oninput(x); });
    const wrap = h('label', { class: 'sl' }, label, inp, v);
    wrap.input = inp; wrap.set = x => { inp.value = x; v.textContent = f(parseFloat(inp.value)); };
    return wrap;
  }
  function button(text, onclick, cls = 'btn') { return h('button', { class: cls, onclick }, text); }
  function check(label, checked, onchange) {
    const i = h('input', { type: 'checkbox' }); i.checked = checked;
    i.addEventListener('change', () => onchange(i.checked));
    const l = h('label', { class: 'chk' }, i, label); l.input = i; return l;
  }
  function seg(options, value, onchange) {
    const wrap = h('div', { class: 'seg' });
    const btns = options.map(([v, t]) => {
      const b = h('button', { class: v === value ? 'on' : '' }, t);
      b.addEventListener('click', () => { btns.forEach(x => x.classList.remove('on')); b.classList.add('on'); onchange(v); });
      wrap.append(b); return b;
    });
    wrap.set = v => btns.forEach((b, i) => b.classList.toggle('on', options[i][0] === v));
    return wrap;
  }
  function stat(k, val) { const v = h('span', { class: 'val' }, val); const e = h('div', { class: 'stat' }, h('span', { class: 'k' }, k), v); e.set = x => v.textContent = x; e.val = v; return e; }
  function card(title, ...kids) { return h('div', { class: 'w-card' }, title ? h('h4', null, title) : null, ...kids); }

  /* Barras verticales con valores positivos y negativos */
  function vbars(values, { range, colors, height = 110, labels } = {}) {
    const wrap = h('div', { class: 'vbars', style: { height: height + 'px' } });
    const zero = h('div', { class: 'zero' });
    wrap.append(zero);
    const cols = [];
    function set(vals, opt = {}) {
      const R = opt.range || range || Math.max(1e-9, ...vals.map(Math.abs));
      const hasNeg = vals.some(v => v < 0) || (opt.sym ?? true);
      const z = hasNeg ? 0.5 : 1;
      zero.style.top = (z * 100) + '%';
      while (cols.length < vals.length) { const bar = h('div', { class: 'bar' }); const c = h('div', { class: 'col' }, bar); wrap.append(c); cols.push(bar); }
      while (cols.length > vals.length) cols.pop().parentNode.remove();
      vals.forEach((v, i) => {
        const frac = clamp(Math.abs(v) / R, 0, 1) * (hasNeg ? 0.5 : 1);
        const b = cols[i];
        b.style.height = (frac * 100) + '%';
        b.style.top = v >= 0 ? ((z - frac) * 100) + '%' : (z * 100) + '%';
        const c = (opt.colors || colors);
        b.style.background = typeof c === 'function' ? c(v, i) : (c ? c[i % c.length] : (v >= 0 ? '#ff9f43' : '#48a0ff'));
        b.title = (labels ? labels[i] + ': ' : '') + fmt(v, 3);
      });
    }
    set(values);
    wrap.set = set;
    return wrap;
  }

  /* Barras horizontales con etiqueta */
  function hbars(items, { max, color = '#3ef0d0', digits = 3, pct = false } = {}) {
    const wrap = h('div', { class: 'hb' });
    function set(its, opt = {}) {
      wrap.innerHTML = '';
      const M = opt.max ?? max ?? Math.max(1e-9, ...its.map(x => Math.abs(x.v)));
      its.forEach(it => {
        const f = h('div', { class: 'fill', style: { width: (clamp(Math.abs(it.v) / M, 0, 1) * 100) + '%', background: it.color || color } });
        wrap.append(h('div', { class: 'lbl' }, it.label), h('div', { class: 'trk' }, f), h('div', { class: 'num' }, pct ? (it.v * 100).toFixed(1) + '%' : fmt(it.v, digits)));
      });
    }
    set(items); wrap.set = set; return wrap;
  }

  /* Matriz de celdas coloreadas */
  function matrix(M, { rowLabels, colLabels, color = v => divColor(v, 1), text = v => fmt(v, 2), cell = 34, onhover, onclick, title } = {}) {
    const rows = M.length, cols = M[0].length;
    const g = h('div', { class: 'mat' });
    const hasR = !!rowLabels, hasC = !!colLabels;
    g.style.gridTemplateColumns = (hasR ? 'auto ' : '') + `repeat(${cols}, ${cell}px)`;
    if (hasC) { if (hasR) g.append(h('div')); colLabels.forEach(c => g.append(h('div', { class: 'ch' }, c))); }
    const cells = [];
    for (let i = 0; i < rows; i++) {
      if (hasR) g.append(h('div', { class: 'rh' }, rowLabels[i]));
      cells.push([]);
      for (let j = 0; j < cols; j++) {
        const c = h('div', { class: 'c' });
        c.style.minWidth = cell + 'px';
        if (onhover) { c.addEventListener('mouseenter', () => onhover(i, j, c)); }
        if (onclick) { c.style.cursor = 'pointer'; c.addEventListener('click', () => onclick(i, j, c)); }
        g.append(c); cells[i].push(c);
      }
    }
    if (onhover) g.addEventListener('mouseleave', () => onhover(-1, -1));
    function set(MM, opt = {}) {
      const col = opt.color || color, tx = opt.text || text;
      for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
        const v = MM[i][j], c = cells[i][j];
        c.style.background = col(v, i, j); c.textContent = tx(v, i, j);
      }
    }
    set(M);
    g.set = set; g.cells = cells;
    g.clearHL = () => cells.flat().forEach(c => c.classList.remove('hl', 'hl2'));
    return g;
  }

  /* Canvas con DPR y redimensionado automático */
  const observers = [];
  function canvas(parent, height, draw) {
    const cv = h('canvas', { class: 'plot' });
    cv.style.height = height + 'px';
    parent.append(cv);
    const ctx = cv.getContext('2d');
    const st = { w: 0, h: height };
    function redraw() {
      const w = cv.clientWidth; if (!w) return;
      const dpr = window.devicePixelRatio || 1;
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(height * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(height * dpr); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      st.w = w; st.h = height;
      ctx.clearRect(0, 0, w, height);
      draw(ctx, w, height);
    }
    const ro = new ResizeObserver(() => redraw());
    ro.observe(cv); observers.push(ro);
    requestAnimationFrame(redraw);
    return { cv, ctx, redraw, st };
  }
  function disconnectAll() { while (observers.length) observers.pop().disconnect(); }

  /* Ejes de un plot simple */
  function axes(ctx, w, hgt, { x0, x1, y0, y1, pad = 34, gridX = 1, gridY = 1, labelX = '', labelY = '' }) {
    const X = x => pad + (x - x0) / (x1 - x0) * (w - pad - 12);
    const Y = y => hgt - pad + 10 - (y - y0) / (y1 - y0) * (hgt - pad - 4);
    ctx.font = '11px ' + getComputedStyle(document.body).getPropertyValue('--mono');
    ctx.strokeStyle = '#13282480'; ctx.lineWidth = 1; ctx.fillStyle = '#5f7a74';
    for (let x = Math.ceil(x0 / gridX) * gridX; x <= x1 + 1e-9; x += gridX) { ctx.beginPath(); ctx.moveTo(X(x), Y(y0)); ctx.lineTo(X(x), Y(y1)); ctx.stroke(); ctx.fillText(+x.toFixed(2), X(x) - 6, Y(y0) + 14); }
    for (let y = Math.ceil(y0 / gridY) * gridY; y <= y1 + 1e-9; y += gridY) { ctx.beginPath(); ctx.moveTo(X(x0), Y(y)); ctx.lineTo(X(x1), Y(y)); ctx.stroke(); ctx.fillText(+y.toFixed(2), 4, Y(y) + 4); }
    ctx.strokeStyle = '#2e4c46';
    if (y0 < 0 && y1 > 0) { ctx.beginPath(); ctx.moveTo(X(x0), Y(0)); ctx.lineTo(X(x1), Y(0)); ctx.stroke(); }
    if (x0 < 0 && x1 > 0) { ctx.beginPath(); ctx.moveTo(X(0), Y(y0)); ctx.lineTo(X(0), Y(y1)); ctx.stroke(); }
    if (labelX) { ctx.fillStyle = '#8da39e'; ctx.fillText(labelX, w - 12 - ctx.measureText(labelX).width, Y(y0) - 6); }
    if (labelY) { ctx.fillStyle = '#8da39e'; ctx.fillText(labelY, X(x0) + 6, Y(y1) + 12); }
    return { X, Y, ix: px => x0 + (px - pad) / (w - pad - 12) * (x1 - x0) };
  }

  /* Resaltado sencillo de Python */
  function highlightPy(src) {
    const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const re = /(#[^\n]*)|("""[\s\S]*?"""|"[^"\n]*"|'[^'\n]*')|\b(def|class|return|for|in|if|else|elif|with|import|from|as|and|or|not|None|True|False|self|super|lambda|while)\b|\b(\d+(?:\.\d+)?(?:e-?\d+)?)\b|\b([A-Za-z_]\w*)(?=\()/g;
    let out = '', last = 0, m;
    while ((m = re.exec(src))) {
      out += esc(src.slice(last, m.index));
      const [t] = m;
      if (m[1]) out += `<span class="c">${esc(t)}</span>`;
      else if (m[2]) out += `<span class="s">${esc(t)}</span>`;
      else if (m[3]) out += `<span class="${t === 'self' ? 'b' : 'k'}">${t}</span>`;
      else if (m[4]) out += `<span class="n">${t}</span>`;
      else out += `<span class="f">${t}</span>`;
      last = m.index + t.length;
    }
    return out + esc(src.slice(last));
  }

  return { h, rng, hashStr, randVec, randMat, sum, mean, variance, dot, norm, cos, matVec, vecMat, matMul, transpose, softmax, erf, Phi, geluExact, geluTanh, relu, sigmoid, clamp, lerp, fmt, fmtInt, fmtBig, divColor, seqColor, HEX, PALETTE, slider, button, check, seg, stat, card, vbars, hbars, matrix, canvas, disconnectAll, axes, highlightPy };
})();
