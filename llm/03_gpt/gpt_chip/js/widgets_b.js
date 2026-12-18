/* Laboratorios: LayerNorm y primera mitad de la atención. */

/* ---------------------------------------------------------------- LayerNorm completa */
W.layerNormLab = (root, ctx, opts) => {
  const { h } = U;
  const grown = !!opts.grown;
  let base = grown ? [1.42, -0.31, 2.25, 0.8, -1.13, 3.01, 0.55, -0.12] : [0.226, 0.347, 0, 0.222, 0, 0];
  let mul = grown ? 10 : 1, add = grown ? 4 : 0, g = 1, b = 0;
  const n = base.length;
  const sliders = h('div', { class: 'w-col' });
  base.forEach((v, i) => sliders.append(U.slider({ label: 'x' + i, min: -3, max: 3, step: 0.01, value: v, fmt: x => x.toFixed(2), width: 120, oninput: x => { base[i] = x; upd(); } })));
  const before = U.vbars(base, { height: 120 }), after = U.vbars(base, { height: 120 });
  const s1 = { m: U.stat('media', ''), v: U.stat('varianza', '') }, s2 = { m: U.stat('media', ''), v: U.stat('varianza', '') };
  const fx = h('div', { class: 'formula', style: { whiteSpace: 'normal' } });
  root.append(h('div', { class: 'w-row' },
    U.card(grown ? 'base del vector (luego × y +)' : 'entrada x (un token, ' + n + ' dims)', sliders,
      h('div', { style: { height: '8px' } }),
      U.slider({ label: 'multiplicar por', min: -1, max: 2, step: 0.01, value: Math.log10(mul), fmt: v => '×' + Math.pow(10, v).toFixed(2), oninput: v => { mul = Math.pow(10, v); upd(); } }),
      U.slider({ label: 'sumar', min: -50, max: 50, step: 0.5, value: add, fmt: v => v.toFixed(1), oninput: v => { add = v; upd(); } })),
    h('div', { class: 'w-col w-grow' },
      U.card('antes', before, h('div', { class: 'kv', style: { marginTop: '8px' } }, Object.values(s1))),
      U.card('después de LayerNorm', after, h('div', { class: 'kv', style: { marginTop: '8px' } }, Object.values(s2)),
        h('div', { class: 'ctl', style: { marginTop: '10px' } },
          U.slider({ label: 'γ (scale)', min: -2, max: 3, step: 0.05, value: 1, fmt: v => v.toFixed(2), oninput: v => { g = v; upd(); } }),
          U.slider({ label: 'β (shift)', min: -2, max: 2, step: 0.05, value: 0, fmt: v => v.toFixed(2), oninput: v => { b = v; upd(); } }))),
      fx)));
  function upd() {
    const x = base.map(v => v * mul + add);
    const m = U.mean(x), va = U.variance(x);
    const y = x.map(v => g * (v - m) / Math.sqrt(va + 1e-5) + b);
    const R = Math.max(...x.map(Math.abs), 1e-3);
    before.set(x, { range: R, colors: ['#f5b14c'] }); after.set(y, { range: Math.max(3, ...y.map(Math.abs)), colors: ['#5cc8ff'] });
    s1.m.set(U.fmt(m, 3)); s1.v.set(U.fmt(va, 3)); s2.m.set(U.fmt(U.mean(y), 3)); s2.v.set(U.fmt(U.variance(y), 3));
    fx.innerHTML = `y = ${U.fmt(g, 2)} · (x − ${U.fmt(m, 3)}) / √(${U.fmt(va, 4)} + 1e-5) + ${U.fmt(b, 2)}<br><span class="muted small">La salida no cambia al multiplicar o sumar una constante a la entrada (salvo el signo si multiplicas por un negativo). Con γ = 1 y β = 0 la media queda en 0 y la varianza en 1.</span>`;
  }
  upd();
};

/* ---------------------------------------------------------------- media y varianza */
W.lnStats = (root) => {
  const { h } = U;
  const x = [0.226, 0.347, 0, 0.222, 0, 0].map(v => v * 10);
  let unb = false;
  const sl = h('div', { class: 'w-col' });
  x.forEach((v, i) => sl.append(U.slider({ label: 'x' + i, min: -5, max: 5, step: 0.01, value: v, fmt: a => a.toFixed(2), width: 140, oninput: a => { x[i] = a; upd(); } })));
  const plot = U.canvas(h('div'), 260, draw);
  const fx = h('div', { class: 'formula', style: { whiteSpace: 'normal' } });
  root.append(h('div', { class: 'ctl' }, U.seg([['b', 'unbiased=False (÷ n)'], ['u', 'unbiased=True (÷ n−1)']], 'b', v => { unb = v === 'u'; upd(); })),
    h('div', { class: 'w-row' }, U.card('valores', sl), h('div', { class: 'w-col w-grow' }, U.card('cada punto es un valor · la línea vertical es la media · los cuadrados son las desviaciones al cuadrado', plot.cv.parentNode), fx)));
  function draw(ctx, w, hh) {
    const m = U.mean(x), R = Math.max(5, ...x.map(Math.abs));
    const A = U.axes(ctx, w, hh, { x0: -R, x1: R, y0: 0, y1: x.length + 0.5, gridX: R > 6 ? 2 : 1, gridY: 100 });
    const px = A.X(1) - A.X(0);
    x.forEach((v, i) => {
      const y = A.Y(i + 0.75), d = v - m, s = Math.abs(d) * px;
      ctx.fillStyle = '#ff7a9c22'; ctx.strokeStyle = '#ff7a9c88';
      const sz = Math.min(s, 34);
      ctx.fillRect(Math.min(A.X(m), A.X(v)), y - sz / 2, s, sz); ctx.strokeRect(Math.min(A.X(m), A.X(v)), y - sz / 2, s, sz);
      ctx.fillStyle = U.PALETTE[i]; ctx.beginPath(); ctx.arc(A.X(v), y, 6, 0, 7); ctx.fill();
      ctx.fillStyle = '#cfe0dc'; ctx.fillText(`x${i}  d²=${(d * d).toFixed(2)}`, A.X(v) + 10, y + 4);
    });
    ctx.strokeStyle = '#3ef0d0'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(A.X(m), A.Y(0)); ctx.lineTo(A.X(m), A.Y(x.length + 0.4)); ctx.stroke(); ctx.lineWidth = 1;
    ctx.fillStyle = '#3ef0d0'; ctx.fillText('μ', A.X(m) + 4, A.Y(x.length + 0.2));
  }
  function upd() {
    const n = x.length, m = U.mean(x), ss = U.sum(x.map(v => (v - m) ** 2));
    const v = ss / (n - (unb ? 1 : 0));
    fx.innerHTML = `μ = (${x.map(a => a.toFixed(2)).join(' + ')}) / ${n} = <b>${m.toFixed(3)}</b><br>σ² = Σ d² / ${unb ? n - 1 : n} = ${ss.toFixed(3)} / ${unb ? n - 1 : n} = <b>${v.toFixed(3)}</b><br><span class="muted small">Con n = ${n} la diferencia entre ÷n y ÷(n−1) es de un ${(100 / (n - 1)).toFixed(0)}%. Con n = 768 sería de un 0.13%.</span>`;
    plot.redraw();
  }
  upd();
};

/* ---------------------------------------------------------------- normalizar */
W.lnNormalize = (root) => {
  const { h } = U;
  let seed = 4, t = 2, x;
  const gen = () => { const r = U.rng(seed); x = Array.from({ length: 10 }, () => 3 + 2.2 * r.normal()); };
  gen();
  const plot = U.canvas(h('div'), 230, draw);
  const tS = U.slider({ label: 'fase', min: 0, max: 2, step: 0.01, value: t, width: 220, fmt: v => v < 1 ? 'centrando' : v < 2 ? 'escalando' : 'listo', oninput: v => { t = v; plot.redraw(); } });
  let raf;
  const play = () => { cancelAnimationFrame(raf); const t0 = performance.now(); const f = now => { t = Math.min(2, (now - t0) / 1400); tS.set(t); plot.redraw(); if (t < 2 && root.isConnected) raf = requestAnimationFrame(f); }; raf = requestAnimationFrame(f); };
  // dim=-1 vs dim=0
  const M = U.randMat(4, 6, U.rng(9)).map((r, i) => r.map((v, j) => v * (1 + j * 0.4) + i * 1.5 + j));
  let dim = -1;
  const mIn = U.matrix(M, { rowLabels: ['tok 0', 'tok 1', 'tok 2', 'tok 3'], colLabels: ['f0', 'f1', 'f2', 'f3', 'f4', 'f5'], color: v => U.divColor(v - 4, 6), text: v => U.fmt(v, 1), cell: 40 });
  const mOut = U.matrix(M, { rowLabels: ['tok 0', 'tok 1', 'tok 2', 'tok 3'], colLabels: ['f0', 'f1', 'f2', 'f3', 'f4', 'f5'], color: v => U.divColor(v, 2), text: v => U.fmt(v, 2), cell: 40 });
  const dnote = h('p', { class: 'note' });
  root.append(
    h('div', { class: 'ctl' }, U.button('▶ reproducir', play, 'btn pri'), tS, U.button('nuevo vector', () => { seed++; gen(); play(); })),
    U.card('los 10 valores de un token', plot.cv.parentNode),
    h('div', { style: { height: '12px' } }),
    U.card('¿sobre qué eje se normaliza?', h('div', { class: 'ctl' }, U.seg([[-1, 'dim=-1 · LayerNorm'], [0, 'dim=0 · estilo BatchNorm']], -1, v => { dim = v; upd2(); })),
      h('div', { class: 'w-row' }, h('div', null, h('div', { class: 'small muted' }, 'entrada [tokens × features]'), mIn), h('div', null, h('div', { class: 'small muted' }, 'normalizado'), mOut)), dnote));
  function draw(ctx, w, hh) {
    const m = U.mean(x), s = Math.sqrt(U.variance(x) + 1e-5);
    const a = Math.min(t, 1), b = Math.max(0, t - 1);
    const cur = x.map(v => { const c = v - a * m; return c / (1 + b * (s - 1)); });
    const A = U.axes(ctx, w, hh, { x0: -4, x1: 9, y0: 0, y1: 3, gridX: 1, gridY: 100 });
    const rows = [['original', x, 2.4], ['ahora', cur, 1.3]];
    rows.forEach(([lbl, vals, yy]) => {
      ctx.fillStyle = '#8da39e'; ctx.fillText(lbl, 40, A.Y(yy) - 14);
      ctx.strokeStyle = '#1e3a35'; ctx.beginPath(); ctx.moveTo(A.X(-4), A.Y(yy)); ctx.lineTo(A.X(9), A.Y(yy)); ctx.stroke();
      vals.forEach((v, i) => { ctx.fillStyle = U.PALETTE[i % 12]; ctx.beginPath(); ctx.arc(A.X(v), A.Y(yy), 6, 0, 7); ctx.fill(); });
      const mm = U.mean(vals), ss = Math.sqrt(U.variance(vals));
      ctx.strokeStyle = '#3ef0d0'; ctx.beginPath(); ctx.moveTo(A.X(mm), A.Y(yy) - 12); ctx.lineTo(A.X(mm), A.Y(yy) + 12); ctx.stroke();
      ctx.fillStyle = '#3ef0d066'; ctx.fillRect(A.X(mm - ss), A.Y(yy) + 14, A.X(mm + ss) - A.X(mm - ss), 4);
      ctx.fillStyle = '#cfe0dc'; ctx.fillText(`μ=${mm.toFixed(2)}  σ=${ss.toFixed(2)}`, A.X(mm) + 8, A.Y(yy) + 30);
    });
    x.forEach((v, i) => { ctx.strokeStyle = U.PALETTE[i % 12] + '55'; ctx.beginPath(); ctx.moveTo(A.X(v), A.Y(2.4)); ctx.lineTo(A.X(cur[i]), A.Y(1.3)); ctx.stroke(); });
  }
  function upd2() {
    const R = M.length, C = M[0].length;
    let out;
    if (dim === -1) out = M.map(r => { const m = U.mean(r), s = Math.sqrt(U.variance(r) + 1e-5); return r.map(v => (v - m) / s); });
    else { const cols = U.transpose(M).map(c => { const m = U.mean(c), s = Math.sqrt(U.variance(c) + 1e-5); return c.map(v => (v - m) / s); }); out = U.transpose(cols); }
    mOut.set(out);
    [mIn, mOut].forEach(mm => mm.cells.forEach((row, i) => row.forEach((c, j) => { c.style.boxShadow = `inset 0 0 0 2px ${U.PALETTE[(dim === -1 ? i : j) % 12]}66`; })));
    dnote.innerHTML = dim === -1 ? 'Cada <b>fila</b> (un token) se normaliza con sus propios valores. El resultado de un token no depende de los demás tokens ni del batch.' : 'Cada <b>columna</b> (una característica) se normaliza mirando todos los tokens del batch. Así funciona BatchNorm. El resultado de un token depende de con quién venga en el batch, algo poco práctico para texto de largo variable.';
    void R; void C;
  }
  upd2();
};

/* ---------------------------------------------------------------- épsilon */
W.lnEps = (root) => {
  const { h } = U;
  const z = U.randVec(8, U.rng(21), 1);
  let lsp = -1, leps = -5, useEps = true, zero = false;
  const out = U.vbars(z, { height: 130 });
  const inn = U.vbars(z, { height: 70 });
  const sts = { v: U.stat('σ²', ''), d: U.stat('divisor √(σ²+ε)', ''), m: U.stat('máx |salida|', '') };
  const note = h('p', { class: 'note' });
  const spS = U.slider({ label: 'dispersión del vector', min: -8, max: 0.5, step: 0.1, value: lsp, fmt: v => '10^' + v.toFixed(1), width: 200, oninput: v => { lsp = v; zero = false; upd(); } });
  root.append(h('div', { class: 'ctl' }, spS,
    U.slider({ label: 'ε', min: -12, max: -1, step: 0.5, value: leps, fmt: v => '1e' + v, oninput: v => { leps = v; upd(); } }),
    U.check('usar ε', true, v => { useEps = v; upd(); }), U.button('todos los valores iguales', () => { zero = true; upd(); })),
    h('div', { class: 'w-row' }, U.card('entrada: 5 + dispersión · ruido', inn), h('div', { class: 'w-col w-grow' }, U.card('salida normalizada', out), h('div', { class: 'kv' }, Object.values(sts)), note)));
  function upd() {
    const sp = zero ? 0 : Math.pow(10, lsp);
    const x = z.map(v => 5 + sp * v);
    const m = U.mean(x), va = U.variance(x), eps = useEps ? Math.pow(10, leps) : 0;
    const d = Math.sqrt(va + eps);
    const y = x.map(v => (v - m) / d);
    inn.set(x.map(v => v - 5), { range: Math.max(sp * 2.5, 1e-12), colors: ['#f5b14c'] });
    const bad = !y.every(Number.isFinite);
    out.set(bad ? y.map(() => 0) : y, { range: 3, colors: [bad ? '#ff7a9c' : '#5cc8ff'] });
    sts.v.set(va.toExponential(2)); sts.d.set(d.toExponential(2)); sts.m.set(bad ? 'NaN' : Math.max(...y.map(Math.abs)).toFixed(3));
    note.innerHTML = bad ? '<b class="hl-bad">0 / 0 = NaN.</b> Sin ε un vector constante rompe el entrenamiento, porque el NaN se propaga a todos los gradientes.' :
      !useEps ? 'Sin ε cualquier diferencia, por pequeña que sea, se amplifica hasta tener varianza 1. Diferencias que son puro ruido numérico terminan pareciendo señal.' :
        va < eps ? 'La varianza es menor que ε. El divisor queda fijo cerca de √ε y la salida se queda pequeña, sin amplificar el ruido.' : 'La varianza es mucho mayor que ε, así que ε casi no cambia nada.';
  }
  upd();
};

/* ---------------------------------------------------------------- scale & shift */
W.lnAffine = (root) => {
  const { h } = U;
  const D = 8;
  const x = U.randVec(D, U.rng(33), 3).map(v => v + 2);
  const m = U.mean(x), s = Math.sqrt(U.variance(x) + 1e-5);
  const xh = x.map(v => (v - m) / s);
  const g = Array(D).fill(1), b = Array(D).fill(0);
  const vIn = U.vbars(x, { height: 80 }), vH = U.vbars(xh, { height: 80 }), vOut = U.vbars(xh, { height: 110 });
  const grid = h('div', { style: { display: 'grid', gridTemplateColumns: 'auto 1fr 1fr', gap: '2px 14px', alignItems: 'center' } });
  const sl = [];
  for (let j = 0; j < D; j++) {
    const sg = U.slider({ label: 'γ' + j, min: -3, max: 8, step: 0.05, value: 1, width: 110, fmt: v => v.toFixed(2), oninput: v => { g[j] = v; upd(); } });
    const sb = U.slider({ label: 'β' + j, min: -6, max: 8, step: 0.05, value: 0, width: 110, fmt: v => v.toFixed(2), oninput: v => { b[j] = v; upd(); } });
    sl.push([sg, sb]);
    grid.append(h('span', { class: 'mono small', style: { color: U.PALETTE[j] } }, 'dim ' + j), sg, sb);
  }
  const diff = U.stat('máx |y − x|', '');
  const setAll = (G, B) => { for (let j = 0; j < D; j++) { g[j] = G(j); b[j] = B(j); sl[j][0].set(g[j]); sl[j][1].set(b[j]); } upd(); };
  root.append(h('div', { class: 'ctl' }, U.button('identidad (γ=1, β=0)', () => setAll(() => 1, () => 0)), U.button('deshacer la normalización (γ=σ, β=μ)', () => setAll(() => s, () => m), 'btn pri'),
    U.button('aleatorio', () => { const r = U.rng(Date.now() % 1e6); setAll(() => r.uniform(-1, 4), () => r.uniform(-3, 3)); })),
    h('div', { class: 'w-row' }, U.card('parámetros por dimensión', grid),
      h('div', { class: 'w-col w-grow' }, U.card('x original', vIn), U.card('x̂ normalizado (fijo)', vH), U.card('y = γ ⊙ x̂ + β', vOut, h('div', { class: 'kv', style: { marginTop: '8px' } }, diff)))));
  function upd() {
    const y = xh.map((v, j) => g[j] * v + b[j]);
    const R = Math.max(...x.map(Math.abs), ...y.map(Math.abs), 3);
    vIn.set(x, { range: R, colors: U.PALETTE }); vH.set(xh, { range: 3, colors: U.PALETTE }); vOut.set(y, { range: R, colors: U.PALETTE });
    const dd = Math.max(...y.map((v, j) => Math.abs(v - x[j])));
    diff.set(dd < 0.02 ? '≈ 0 ✓' : dd.toFixed(2));
  }
  upd();
};

/* ---------------------------------------------------------------- Pre-LN vs Post-LN (autodiff real) */
const AD = (() => {
  class V { constructor(d, p = [], b = null) { this.d = d; this.g = 0; this.p = p; this.b = b; } }
  const c = x => x instanceof V ? x : new V(x);
  const add = (a, b) => { a = c(a); b = c(b); const o = new V(a.d + b.d, [a, b]); o.b = () => { a.g += o.g; b.g += o.g; }; return o; };
  const mul = (a, b) => { a = c(a); b = c(b); const o = new V(a.d * b.d, [a, b]); o.b = () => { a.g += b.d * o.g; b.g += a.d * o.g; }; return o; };
  const tanh = a => { const t = Math.tanh(a.d); const o = new V(t, [a]); o.b = () => { a.g += (1 - t * t) * o.g; }; return o; };
  const rsqrt = a => { const r = 1 / Math.sqrt(a.d); const o = new V(r, [a]); o.b = () => { a.g += -0.5 * r * r * r * o.g; }; return o; };
  const sumv = arr => { const o = new V(arr.reduce((s, x) => s + x.d, 0), arr); o.b = () => arr.forEach(x => x.g += o.g); return o; };
  const dotv = (w, x) => { const o = new V(w.reduce((s, wi, i) => s + wi.d * x[i].d, 0), [...w, ...x]); o.b = () => { for (let i = 0; i < w.length; i++) { w[i].g += x[i].d * o.g; x[i].g += w[i].d * o.g; } }; return o; };
  const gelu = a => { const k = Math.sqrt(2 / Math.PI); const inner = mul(k, add(a, mul(0.044715, mul(a, mul(a, a))))); return mul(mul(0.5, a), add(1, tanh(inner))); };
  function ln(x) { const n = x.length; const m = mul(1 / n, sumv(x)); const cs = x.map(v => add(v, mul(-1, m))); const va = mul(1 / n, sumv(cs.map(v => mul(v, v)))); const r = rsqrt(add(va, 1e-5)); return cs.map(v => mul(v, r)); }
  function backward(out) {
    const topo = [], seen = new Set();
    const st = [[out, false]];
    while (st.length) { const [v, done] = st.pop(); if (done) { topo.push(v); continue; } if (seen.has(v)) continue; seen.add(v); st.push([v, true]); v.p.forEach(p => { if (!seen.has(p)) st.push([p, false]); }); }
    out.g = 1; for (let i = topo.length - 1; i >= 0; i--) topo[i].b && topo[i].b();
  }
  return { V, add, mul, gelu, ln, dotv, sumv, backward };
})();

W.prePost = (root) => {
  const { h } = U;
  let kind = 'pre', L = 12;
  const diag = h('div', { style: { minWidth: '250px' } });
  const plot = U.canvas(h('div'), 240, draw);
  let res = null;
  const lSl = U.slider({ label: 'bloques', min: 2, max: 24, value: L, oninput: v => { L = v; compute(); } });
  root.append(h('div', { class: 'ctl' }, U.seg([['pre', 'Pre-LN (GPT-2)'], ['post', 'Post-LN (2017)']], kind, v => { kind = v; drawDiag(); plot.redraw(); }), lSl),
    h('div', { class: 'w-row' }, U.card('un bloque', diag),
      h('div', { class: 'w-col w-grow' }, U.card('‖∂loss/∂x‖ que llega a la entrada de cada bloque (1 = primer bloque)', plot.cv.parentNode,
        h('div', { class: 'legend' }, h('span', null, h('i', { style: { background: '#3ef0d0' } }), 'Pre-LN'), h('span', null, h('i', { style: { background: '#ff7a9c' } }), 'Post-LN'))),
        h('p', { class: 'note', html: 'Simulación real calculada con backpropagation en tu navegador. Cada bloque es una feed forward pequeña (16 → 32 → 16) con pesos aleatorios, y la loss es la suma de cuadrados de la salida. La gráfica mide el gradiente que llega a la corriente residual en la entrada de cada bloque. En Pre-LN las barras quedan casi planas, porque el shortcut lleva el gradiente sin cambios de un bloque al anterior. En Post-LN cada LayerNorm del camino lo vuelve a escalar y el tamaño salta de un bloque a otro. En modelos grandes ese comportamiento es el que obliga a usar warmup del learning rate.' }))));
  function drawDiag() {
    const box = (t, c) => `<div style="border:1px solid ${c};border-radius:6px;padding:4px 10px;margin:4px auto;width:150px;text-align:center;font:12px var(--mono);color:${c}">${t}</div>`;
    const ar = '<div style="text-align:center;color:#56706a">↓</div>';
    diag.innerHTML = kind === 'pre'
      ? `<div class="mono small muted" style="text-align:center">x</div>${ar}${box('LayerNorm', '#5cc8ff')}${ar}${box('F (atención o FF)', '#f5b14c')}${ar}${box('x + F(LN(x))', '#ffd166')}${ar}<div class="mono small muted" style="text-align:center">el shortcut lleva x sin tocar</div><p class="note">La suma usa la x original. De la entrada a la salida existe un camino que solo pasa por sumas.</p>`
      : `<div class="mono small muted" style="text-align:center">x</div>${ar}${box('F (atención o FF)', '#f5b14c')}${ar}${box('x + F(x)', '#ffd166')}${ar}${box('LayerNorm', '#5cc8ff')}${ar}<div class="mono small muted" style="text-align:center">el shortcut también pasa por la norma</div><p class="note">Cada bloque normaliza el resultado de la suma. El gradiente que vuelve por el shortcut atraviesa una LayerNorm por bloque.</p>`;
  }
  function run(pre) {
    const r = U.rng(77), D = 16, Hd = 32;
    const P = Array.from({ length: L }, () => ({ W1: Array.from({ length: Hd }, () => Array.from({ length: D }, () => new AD.V(r.normal() / Math.sqrt(D)))), W2: Array.from({ length: D }, () => Array.from({ length: Hd }, () => new AD.V(r.normal() / Math.sqrt(Hd)))) }));
    const r2 = U.rng(5);
    let x = Array.from({ length: D }, () => new AD.V(r2.normal()));
    const ins = [];
    for (const B of P) {
      ins.push(x);
      const inp = pre ? AD.ln(x) : x;
      const hdn = B.W1.map(w => AD.gelu(AD.dotv(w, inp)));
      const f = B.W2.map(w => AD.dotv(w, hdn));
      const s = x.map((v, i) => AD.add(v, f[i]));
      x = pre ? s : AD.ln(s);
    }
    if (pre) x = AD.ln(x);
    const loss = AD.sumv(x.map((v, i) => AD.mul(AD.mul(v, v), 0.5 + 0.1 * i)));
    AD.backward(loss);
    return ins.map(xs => Math.sqrt(U.sum(xs.map(v => v.g * v.g))));
  }
  function compute() { res = { pre: run(true), post: run(false) }; plot.redraw(); }
  function draw(ctx, w, hh) {
    if (!res) return;
    const all = [...res.pre, ...res.post].map(v => Math.log10(v + 1e-12));
    const y0 = Math.floor(Math.min(...all)), y1 = Math.ceil(Math.max(...all));
    const A = U.axes(ctx, w, hh, { x0: 0.5, x1: L + 0.5, y0, y1: y1 === y0 ? y0 + 1 : y1, gridX: L > 12 ? 2 : 1, gridY: 1, labelX: 'bloque', labelY: 'log₁₀ ‖grad‖' });
    const bw = (A.X(1) - A.X(0)) * 0.36;
    [['pre', '#3ef0d0', -1], ['post', '#ff7a9c', 1]].forEach(([k, c, o]) => {
      res[k].forEach((v, i) => { const lv = Math.log10(v + 1e-12); ctx.fillStyle = kind === k ? c : c + '55'; const x = A.X(i + 1) + o * bw / 2 - bw / 2; ctx.fillRect(x, A.Y(lv), bw, A.Y(y0) - A.Y(lv)); });
    });
  }
  drawDiag(); compute();
};

/* ---------------------------------------------------------------- MHA: mapa de atención */
W.attentionHeatmap = (root) => {
  const { h } = U;
  let text = 'Every effort moves you forward', head = 0, masked = true, hover = -1;
  const D = 16, dk = 8, NH = 12;
  const heads = Array.from({ length: NH }, (_, i) => { const r = U.rng(500 + i); return { Wq: U.randMat(D, dk, r, 0.9), Wk: U.randMat(D, dk, r, 0.9) }; });
  const posE = U.randMat(16, D, U.rng(17), 0.5);
  const names = ['token anterior', 'primer token', 'sí mismo'];
  const inp = h('input', { class: 'w-in', value: text, style: { width: '360px' } });
  inp.addEventListener('input', () => { text = inp.value; upd(); });
  const main = h('div'), thumbs = h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(6, auto)', gap: '8px' } }), rowBox = h('div', { style: { minWidth: '240px' } });
  const hsel = h('div', { class: 'ctl' });
  root.append(h('div', { class: 'ctl' }, h('span', { class: 'muted small' }, 'frase'), inp, U.check('máscara causal', true, v => { masked = v; upd(); })),
    hsel,
    h('div', { class: 'w-row' }, U.card('pesos de atención · filas = query · columnas = key', main), U.card('fila seleccionada', rowBox), U.card('las 12 cabezas', thumbs)),
    h('p', { class: 'note', html: 'Las cabezas 1 a 3 están construidas a mano para imitar patrones que se observan en modelos entrenados (mirar el token anterior, el primer token o a sí mismo). Las demás usan pesos aleatorios. En un GPT-2 entrenado cada bloque tiene 12 cabezas con patrones aprendidos.' }));
  function weights(toks, hi) {
    const T = toks.length;
    const X = toks.map((w, i) => U.randVec(D, U.rng(U.hashStr(w.toLowerCase())), 1).map((v, j) => v + posE[i % 16][j]));
    let S;
    if (hi === 0) S = toks.map((_, i) => toks.map((_, j) => (j === i - 1 ? 6 : 0) + (i === 0 && j === 0 ? 6 : 0)));
    else if (hi === 1) S = toks.map(() => toks.map((_, j) => j === 0 ? 5 : 0));
    else if (hi === 2) S = toks.map((_, i) => toks.map((_, j) => j === i ? 5 : 0));
    else { const { Wq, Wk } = heads[hi]; const Q = X.map(x => U.vecMat(x, Wq)), K = X.map(x => U.vecMat(x, Wk)); S = Q.map(q => K.map(k => U.dot(q, k) / Math.sqrt(dk))); }
    return S.map((row, i) => U.softmax(row.map((v, j) => masked && j > i ? -Infinity : v)));
  }
  function upd() {
    const toks = text.trim().split(/\s+/).filter(Boolean).slice(0, 10);
    if (!toks.length) return;
    hsel.innerHTML = '';
    hsel.append(h('span', { class: 'muted small' }, 'cabeza'));
    for (let i = 0; i < NH; i++) hsel.append(U.button(String(i + 1) + (i < 3 ? ' · ' + names[i] : ''), () => { head = i; upd(); }, 'btn' + (i === head ? ' on' : '')));
    const A = weights(toks, head);
    main.innerHTML = '';
    const m = U.matrix(A, { rowLabels: toks, colLabels: toks.map(t => t.slice(0, 6)), color: (v, i, j) => masked && j > i ? '#050909' : U.seqColor(v, 1), text: (v, i, j) => masked && j > i ? '' : v.toFixed(2), cell: 50, onhover: i => { hover = i; showRow(toks, A); } });
    main.append(m);
    showRow(toks, A);
    thumbs.innerHTML = '';
    for (let k = 0; k < NH; k++) {
      const Ak = weights(toks, k);
      const t = U.matrix(Ak, { color: v => U.seqColor(v, 1), text: () => '', cell: 9 });
      t.style.gap = '1px'; t.querySelectorAll('.c').forEach(c => { c.style.height = '9px'; c.style.borderRadius = '1px'; });
      const wrap = h('div', { style: { cursor: 'pointer', padding: '4px', borderRadius: '6px', border: '1px solid ' + (k === head ? '#3ef0d0' : 'transparent') }, onclick: () => { head = k; upd(); } }, t, h('div', { class: 'small muted', style: { textAlign: 'center' } }, k + 1));
      thumbs.append(wrap);
    }
  }
  function showRow(toks, A) {
    const i = hover >= 0 ? hover : toks.length - 1;
    rowBox.innerHTML = '';
    rowBox.append(h('div', { class: 'small', style: { marginBottom: '6px' } }, h('b', null, `"${toks[i]}"`), ' reparte su atención así:'));
    rowBox.append(U.hbars(toks.map((t, j) => ({ label: t, v: A[i][j], color: j > i && masked ? '#333' : '#3ef0d0' })), { max: 1, digits: 2 }));
    rowBox.append(h('p', { class: 'note' }, `Suma = ${U.sum(A[i]).toFixed(2)}. Pasa el mouse por otra fila del mapa.`));
  }
  upd();
};

/* ---------------------------------------------------------------- Q K V */
W.qkvMatmul = (root) => {
  const { h } = U;
  const words = ['Your', 'journey', 'starts', 'with', 'one', 'step'];
  const X = [[0.43, 0.15, 0.89], [0.55, 0.87, 0.66], [0.57, 0.85, 0.64], [0.22, 0.58, 0.33], [0.77, 0.25, 0.10], [0.05, 0.80, 0.55]];
  let kind = 'q', dout = 2;
  const Ws = {};
  const mkW = () => { ['q', 'k', 'v'].forEach((k, i) => { const r = U.rng(40 + i); Ws[k] = Array.from({ length: 3 }, () => Array.from({ length: dout }, () => +r().toFixed(2))); }); };
  const box = h('div', { class: 'w-row', style: { alignItems: 'center' } }), calc = h('div', { class: 'formula', style: { minHeight: '2.6em', whiteSpace: 'normal' } });
  const col = { q: '#3ef0d0', k: '#f5b14c', v: '#a78bfa' };
  root.append(h('div', { class: 'ctl' }, U.seg([['q', 'Query = X · W_q'], ['k', 'Key = X · W_k'], ['v', 'Value = X · W_v']], kind, v => { kind = v; upd(); }),
    U.slider({ label: 'd_out', min: 1, max: 4, value: dout, oninput: v => { dout = v; mkW(); upd(); } })), box, calc);
  function upd() {
    const Wm = Ws[kind], R = U.matMul(X, Wm);
    box.innerHTML = '';
    const mX = U.matrix(X, { rowLabels: words, colLabels: ['x0', 'x1', 'x2'], color: v => U.seqColor(v, 1, [245, 177, 76]), cell: 46 });
    const mW = U.matrix(Wm, { colLabels: Wm[0].map((_, j) => 'c' + j), rowLabels: ['x0', 'x1', 'x2'], color: v => U.seqColor(v, 1, [167, 139, 250]), cell: 46 });
    const mR = U.matrix(R, { rowLabels: words, colLabels: R[0].map((_, j) => kind + j), color: v => U.seqColor(v, 2, kind === 'q' ? [62, 240, 208] : kind === 'k' ? [245, 177, 76] : [167, 139, 250]), cell: 46,
      onhover: (i, j) => {
        mX.clearHL(); mW.clearHL(); mR.clearHL();
        if (i < 0) { calc.innerHTML = '<span class="muted">pasa el mouse sobre el resultado</span>'; return; }
        mX.cells[i].forEach(c => c.classList.add('hl')); mW.cells.forEach(r => r[j].classList.add('hl2')); mR.cells[i][j].classList.add('hl');
        calc.innerHTML = `${kind.toUpperCase()}[${words[i]}][${j}] = ` + X[i].map((x, m) => `${x.toFixed(2)}×${Wm[m][j].toFixed(2)}`).join(' + ') + ` = <b style="color:${col[kind]}">${R[i][j].toFixed(3)}</b>`;
      } });
    box.append(h('div', null, h('div', { class: 'small muted' }, 'X  [6 × 3]'), mX), h('div', { class: 'op mono', style: { fontSize: '22px', color: '#56706a' } }, '·'),
      h('div', null, h('div', { class: 'small muted' }, `W_${kind}  [3 × ${dout}]`), mW), h('div', { class: 'mono', style: { fontSize: '22px', color: '#56706a' } }, '='),
      h('div', null, h('div', { class: 'small muted' }, `${kind.toUpperCase()}  [6 × ${dout}]`), mR));
    calc.innerHTML = '<span class="muted">pasa el mouse sobre el resultado</span>';
  }
  mkW(); upd();
};

/* ---------------------------------------------------------------- dividir en cabezas */
W.headSplit = (root) => {
  const { h } = U;
  const opts = [1, 2, 3, 4, 6, 8, 12, 16, 24];
  let H = 12;
  const T = 4, cellsN = 48;
  const bar = h('div', { style: { display: 'flex', height: '34px', borderRadius: '6px', overflow: 'hidden', border: '1px solid #1d332f' } });
  const flow = h('div', { class: 'flowline' }), before = h('div'), after = h('div', { class: 'w-row' });
  const sts = { hd: U.stat('head_dim', ''), p: U.stat('parámetros W_q+W_k+W_v', U.fmtInt(3 * 768 * 768)), s: U.stat('scores por token', '') };
  const sel = h('div', { class: 'ctl' });
  root.append(sel, U.card('las 768 columnas de Q, repartidas entre cabezas', bar), h('div', { style: { height: '10px' } }), flow,
    h('div', { class: 'w-row', style: { marginTop: '12px' } }, U.card(`Q antes · [T=${T}, 768]  (cada celda = 16 columnas)`, before), U.card('después de view + transpose · [H, T, head_dim]', after)),
    h('div', { class: 'kv', style: { marginTop: '10px' } }, Object.values(sts)));
  function upd() {
    sel.innerHTML = ''; sel.append(h('span', { class: 'muted small' }, 'n_heads'));
    opts.forEach(o => sel.append(U.button(String(o), () => { H = o; upd(); }, 'btn' + (o === H ? ' on' : ''))));
    const hd = 768 / H;
    bar.innerHTML = '';
    for (let i = 0; i < H; i++) bar.append(h('div', { style: { flex: 1, background: U.PALETTE[i % 12] + 'cc', borderRight: '1px solid #000', display: 'flex', alignItems: 'center', justifyContent: 'center', font: '10px var(--mono)', color: '#000' } }, H <= 16 ? hd : ''));
    flow.innerHTML = '';
    [['queries', '[b, 4, 768]'], [`.view(b, 4, ${H}, ${hd})`, `[b, 4, ${H}, ${hd}]`], ['.transpose(1, 2)', `[b, ${H}, 4, ${hd}]`], ['@ keys.transpose(2,3)', `[b, ${H}, 4, 4]`]].forEach(([k, s], i) => { if (i) flow.append(h('span', { class: 'ar' }, '→')); flow.append(h('span', { class: 'st' }, h('span', { class: 'muted' }, k + ' '), s)); });
    const per = cellsN / H;
    const colorOf = j => U.PALETTE[Math.floor(j / per) % 12];
    before.innerHTML = '';
    const mb = U.matrix(Array.from({ length: T }, () => Array(cellsN).fill(0)), { rowLabels: ['t0', 't1', 't2', 't3'], color: (v, i, j) => colorOf(j) + (i % 2 ? 'aa' : 'ee'), text: () => '', cell: 9 });
    mb.style.gap = '1px'; mb.querySelectorAll('.c').forEach(c => c.style.height = '18px');
    before.append(mb);
    after.innerHTML = '';
    for (let k = 0; k < H; k++) {
      const m = U.matrix(Array.from({ length: T }, () => Array(per).fill(0)), { color: (v, i) => U.PALETTE[k % 12] + (i % 2 ? 'aa' : 'ee'), text: () => '', cell: 9 });
      m.style.gap = '1px'; m.querySelectorAll('.c').forEach(c => c.style.height = '18px');
      after.append(h('div', null, h('div', { class: 'small muted' }, 'cabeza ' + (k + 1)), m));
    }
    sts.hd.set(hd); sts.s.set(`${H} × T`);
  }
  upd();
};

/* ---------------------------------------------------------------- producto punto 2D */
W.dotProduct = (root) => {
  const { h } = U;
  const pts = { q: [1.6, 0.8], k1: [1.4, 1.2], k2: [-0.4, 1.6], k3: [-1.5, -0.9] };
  const cols = { q: '#3ef0d0', k1: '#f5b14c', k2: '#a78bfa', k3: '#ff7a9c' };
  let drag = null;
  const wrap = h('div');
  const plot = U.canvas(wrap, 380, draw);
  const sc = h('div'), wt = h('div');
  root.append(h('div', { class: 'w-row' }, h('div', { class: 'w-grow', style: { flex: '1 1 380px' } }, U.card('arrastra las puntas de las flechas', wrap)),
    h('div', { class: 'w-col', style: { minWidth: '260px' } }, U.card('scores q · kⱼ', sc), U.card('pesos = softmax(scores)', wt))));
  let A;
  function draw(ctx, w, hh) {
    A = U.axes(ctx, w, hh, { x0: -2.6, x1: 2.6, y0: -2.2, y1: 2.2, gridX: 1, gridY: 1, pad: 26 });
    const o = [A.X(0), A.Y(0)];
    const q = pts.q, qn = Math.hypot(...q);
    ['k1', 'k2', 'k3'].forEach(k => { // proyección de k sobre q
      const kk = pts[k], t = (kk[0] * q[0] + kk[1] * q[1]) / (qn * qn);
      ctx.setLineDash([3, 4]); ctx.strokeStyle = cols[k] + '88'; ctx.beginPath(); ctx.moveTo(A.X(kk[0]), A.Y(kk[1])); ctx.lineTo(A.X(q[0] * t), A.Y(q[1] * t)); ctx.stroke(); ctx.setLineDash([]);
    });
    Object.entries(pts).forEach(([k, p]) => {
      ctx.strokeStyle = cols[k]; ctx.fillStyle = cols[k]; ctx.lineWidth = k === 'q' ? 3 : 2;
      ctx.beginPath(); ctx.moveTo(...o); ctx.lineTo(A.X(p[0]), A.Y(p[1])); ctx.stroke();
      ctx.beginPath(); ctx.arc(A.X(p[0]), A.Y(p[1]), 7, 0, 7); ctx.fill();
      ctx.fillStyle = '#e4ecea'; ctx.font = '13px var(--mono)'; ctx.fillText(k, A.X(p[0]) + 10, A.Y(p[1]) - 8);
    });
    ctx.lineWidth = 1;
  }
  function upd() {
    const s = ['k1', 'k2', 'k3'].map(k => U.dot(pts.q, pts[k]));
    sc.innerHTML = ''; sc.append(U.hbars(s.map((v, i) => ({ label: 'q·k' + (i + 1), v, color: v >= 0 ? cols['k' + (i + 1)] : '#555' })), { max: 6, digits: 2 }));
    const w = U.softmax(s);
    wt.innerHTML = ''; wt.append(U.hbars(w.map((v, i) => ({ label: 'α' + (i + 1), v, color: cols['k' + (i + 1)] })), { max: 1, digits: 2 }));
    const ang = k => Math.acos(U.clamp(U.cos(pts.q, pts[k]), -1, 1)) * 180 / Math.PI;
    wt.append(h('p', { class: 'note' }, `Ángulos con q: ${['k1', 'k2', 'k3'].map(k => k + ' ' + ang(k).toFixed(0) + '°').join(' · ')}. Una key larga y bien alineada gana más peso.`));
    plot.redraw();
  }
  const pos = e => { const r = plot.cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  plot.cv.addEventListener('pointerdown', e => { const [x, y] = pos(e); let best = null, bd = 18; Object.entries(pts).forEach(([k, p]) => { const d = Math.hypot(A.X(p[0]) - x, A.Y(p[1]) - y); if (d < bd) { bd = d; best = k; } }); drag = best; if (drag) plot.cv.setPointerCapture(e.pointerId); });
  plot.cv.addEventListener('pointermove', e => { const [x, y] = pos(e); if (!drag) { plot.cv.style.cursor = Object.values(pts).some(p => Math.hypot(A.X(p[0]) - x, A.Y(p[1]) - y) < 18) ? 'grab' : 'default'; return; } const px = A.ix(x); const py = -2.2 + (A.Y(-2.2) - y) / (A.Y(-2.2) - A.Y(2.2)) * 4.4; pts[drag] = [U.clamp(px, -2.5, 2.5), U.clamp(py, -2.1, 2.1)]; upd(); });
  plot.cv.addEventListener('pointerup', () => drag = null);
  upd();
};

/* ---------------------------------------------------------------- escalado √dk */
W.scaling = (root) => {
  const { h } = U;
  let ldk = 6, seed = 1;
  const raw = h('div'), scl = h('div');
  const sts = { sr: U.stat('desv. scores crudos', ''), ss: U.stat('desv. escalados', ''), mr: U.stat('máx peso crudo', ''), ms: U.stat('máx peso escalado', '') };
  root.append(h('div', { class: 'ctl' }, U.slider({ label: 'dₖ', min: 1, max: 10, step: 1, value: ldk, fmt: v => String(2 ** v), oninput: v => { ldk = v; upd(); } }), U.button('nuevo muestreo', () => { seed++; upd(); })),
    h('div', { class: 'grid2' }, U.card('softmax(q·k)  sin escalar', raw), U.card('softmax(q·k / √dₖ)', scl)),
    h('div', { class: 'kv', style: { marginTop: '12px' } }, Object.values(sts)),
    h('p', { class: 'note', html: 'Las desviaciones se estiman con 400 pares aleatorios de componentes N(0, 1). La de los scores crudos crece como √dₖ. Con el escalado se queda cerca de 1 para cualquier dₖ.' }));
  function upd() {
    const dk = 2 ** ldk, r = U.rng(seed * 31 + ldk);
    const q = U.randVec(dk, r), ks = Array.from({ length: 8 }, () => U.randVec(dk, r));
    const s = ks.map(k => U.dot(q, k));
    const wr = U.softmax(s), ws = U.softmax(s.map(v => v / Math.sqrt(dk)));
    raw.innerHTML = ''; raw.append(U.hbars(wr.map((v, i) => ({ label: 'k' + i + ' ' + U.fmt(s[i], 1).padStart(6), v, color: '#ff7a9c' })), { max: 1, digits: 3 }));
    scl.innerHTML = ''; scl.append(U.hbars(ws.map((v, i) => ({ label: 'k' + i + ' ' + U.fmt(s[i] / Math.sqrt(dk), 2).padStart(6), v, color: '#3ef0d0' })), { max: 1, digits: 3 }));
    const r2 = U.rng(seed + 99); const samp = Array.from({ length: 400 }, () => U.dot(U.randVec(dk, r2), U.randVec(dk, r2)));
    const sd = Math.sqrt(U.variance(samp));
    sts.sr.set(`${sd.toFixed(2)} (√${dk}=${Math.sqrt(dk).toFixed(1)})`); sts.ss.set((sd / Math.sqrt(dk)).toFixed(2)); sts.mr.set(Math.max(...wr).toFixed(3)); sts.ms.set(Math.max(...ws).toFixed(3));
  }
  upd();
};
