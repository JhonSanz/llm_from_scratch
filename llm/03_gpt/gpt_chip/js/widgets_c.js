/* Laboratorios: máscara, softmax, contexto, shortcut, feed forward, salida y generación. */

/* ---------------------------------------------------------------- máscara causal */
W.causalMask = (root) => {
  const { h } = U;
  const words = ['Your', 'journey', 'starts', 'with', 'one', 'step'];
  const T = words.length;
  let step = 3, row = 3, seed = 2;
  let S;
  const gen = () => { S = U.randMat(T, T, U.rng(seed), 1.4); };
  gen();
  const box = h('div'), info = h('div', { class: 'note' }), cmp = h('div', { class: 'note' });
  const stepSeg = U.seg([[1, '① scores'], [2, '② máscara −∞'], [3, '③ softmax']], step, v => { step = v; upd(); });
  root.append(h('div', { class: 'ctl' }, stepSeg, U.button('nuevos scores', () => { seed++; gen(); upd(); })),
    h('div', { class: 'w-row' }, U.card('matriz T × T · fila = token que pregunta', box), h('div', { class: 'w-col w-grow' }, U.card('qué ve la fila seleccionada', info), U.card('máscara después del softmax (capítulo 3)', cmp))));
  function upd() {
    const M = S.map((r, i) => r.map((v, j) => step >= 2 && j > i ? -Infinity : v));
    const A = M.map(r => U.softmax(r));
    const show = step === 3 ? A : M;
    box.innerHTML = '';
    const m = U.matrix(show, { rowLabels: words, colLabels: words.map(w => w.slice(0, 5)), cell: 52,
      color: (v, i, j) => v === -Infinity ? '#1a0b10' : step === 3 ? (j > i ? '#050909' : U.seqColor(v, 1)) : U.divColor(v, 3),
      text: v => v === -Infinity ? '−∞' : U.fmt(v, 2), onclick: i => { row = i; upd(); } });
    m.cells[row].forEach(c => c.classList.add('hl'));
    box.append(m, h('div', { class: 'small muted', style: { marginTop: '6px' } }, 'click en una fila'));
    info.innerHTML = `<b>"${words[row]}"</b> (posición ${row}) puede mirar ${words.slice(0, row + 1).map(w => '<span class="pill">' + w + '</span>').join(' ')}` +
      (row < T - 1 ? ` y no puede mirar ${words.slice(row + 1).map(w => '<span class="pill" style="opacity:.4">' + w + '</span>').join(' ')}.` : '. Es el último token, ve toda la frase.') +
      (step === 3 ? `<br>Sus pesos suman ${U.sum(A[row]).toFixed(3)}.` : '');
    const naive = S.map(r => U.softmax(r)).map((r, i) => { const z = r.map((v, j) => j > i ? 0 : v); const s = U.sum(z); return z.map(v => v / s); });
    const diff = Math.max(...naive.flat().map((v, k) => Math.abs(v - A.flat()[k])));
    cmp.innerHTML = `Otra forma es hacer softmax sin máscara, poner 0 sobre la diagonal y volver a normalizar cada fila. La diferencia máxima con el método de −∞ es <b>${diff.toExponential(1)}</b>. Dan lo mismo, pero el de −∞ hace un solo softmax.`;
  }
  upd();
};

/* ---------------------------------------------------------------- softmax */
W.softmaxLab = (root) => {
  const { h } = U;
  const labels = ['forward', 'ahead', 'back', 'home', 'up'];
  const z = [2.0, 1.0, 0.1, -0.5, -1.2];
  let T = 1;
  const sls = labels.map((l, i) => U.slider({ label: l.padEnd(8), min: -8, max: 12, step: 0.1, value: z[i], fmt: v => v.toFixed(1), width: 150, oninput: v => { z[i] = v; upd(); } }));
  const expBox = h('div'), pBox = h('div');
  const sts = { s: U.stat('Σ probabilidades', ''), e: U.stat('Σ e^z (sin restar máx.)', ''), a: U.stat('argmax', ''), H: U.stat('entropía (bits)', '') };
  root.append(h('div', { class: 'w-row' },
    U.card('logits z', h('div', { class: 'w-col' }, sls), h('div', { class: 'ctl', style: { marginTop: '10px' } },
      U.button('sumar 5 a todos', () => { z.forEach((v, i) => { z[i] = v + 5; sls[i].set(z[i]); }); upd(); }), U.button('restar 5', () => { z.forEach((v, i) => { z[i] = v - 5; sls[i].set(z[i]); }); upd(); })),
      U.slider({ label: 'temperatura T', min: 0.05, max: 5, step: 0.05, value: 1, fmt: v => v.toFixed(2), oninput: v => { T = v; upd(); } })),
    h('div', { class: 'w-col w-grow' }, U.card('e^(z/T)', expBox), U.card('softmax = e^(z/T) / Σ', pBox), h('div', { class: 'kv' }, Object.values(sts)))));
  function upd() {
    const e = z.map(v => Math.exp(v / T));
    const p = U.softmax(z, T);
    expBox.innerHTML = ''; expBox.append(U.hbars(e.map((v, i) => ({ label: labels[i], v, color: '#f5b14c' })), { digits: 2 }));
    pBox.innerHTML = ''; pBox.append(U.hbars(p.map((v, i) => ({ label: labels[i], v, color: '#3ef0d0' })), { max: 1, pct: true }));
    sts.s.set(U.sum(p).toFixed(4)); const se = U.sum(e); sts.e.set(se > 1e6 ? se.toExponential(2) : se.toFixed(2));
    sts.a.set(labels[p.indexOf(Math.max(...p))]); sts.H.set((-U.sum(p.map(v => v > 0 ? v * Math.log2(v) : 0))).toFixed(3));
  }
  upd();
};

/* ---------------------------------------------------------------- dropout de atención */
W.attnDropout = (root) => {
  const { h } = U;
  const T = 6, words = ['Your', 'journey', 'starts', 'with', 'one', 'step'];
  const A = U.randMat(T, T, U.rng(8), 1.2).map((r, i) => U.softmax(r.map((v, j) => j > i ? -Infinity : v)));
  let p = 0.3, train = true, seed = 1;
  const box = h('div');
  root.append(h('div', { class: 'ctl' }, U.slider({ label: 'p', min: 0, max: 0.8, step: 0.05, value: p, fmt: v => v.toFixed(2), oninput: v => { p = v; upd(); } }),
    U.seg([['t', 'train'], ['e', 'eval']], 't', v => { train = v === 't'; upd(); }), U.button('nueva máscara', () => { seed++; upd(); })), box);
  function upd() {
    const r = U.rng(seed * 13);
    const D = A.map((row, i) => row.map((v, j) => j > i ? 0 : !train ? v : r() < p ? -1 : v / (1 - p)));
    box.innerHTML = '';
    const M = D.map((row, i) => [...row, U.sum(row.map(v => Math.max(0, v)))]);
    const m = U.matrix(M, { rowLabels: words, colLabels: [...words.map(w => w.slice(0, 5)), 'Σ fila'], cell: 54,
      color: (v, i, j) => j === T ? '#0b1a18' : v === -1 ? '#2a0d14' : j > i ? '#050909' : U.seqColor(v, 1.4),
      text: (v, i, j) => j === T ? v.toFixed(2) : v === -1 ? '✕' : j > i ? '' : v.toFixed(2) });
    box.append(U.card(train ? 'pesos después de Dropout · ✕ = conexión apagada' : 'modo eval: los pesos pasan sin cambios', m),
      h('p', { class: 'note', html: train ? `Las conexiones que sobreviven se multiplican por 1/(1−p) = ${(1 / (1 - p)).toFixed(2)}. Por eso algunas filas suman más de 1 y otras menos. En promedio siguen sumando 1.` : 'En evaluación cada fila suma exactamente 1.' }));
  }
  upd();
};

/* ---------------------------------------------------------------- vectores de contexto */
W.contextSum = (root) => {
  const { h } = U;
  const V = [[1.8, 0.4], [0.5, 1.7], [-1.4, 1.0], [-0.6, -1.5]];
  const names = ['Your', 'journey', 'starts', 'with'];
  const raw = [0.6, 0.3, 0.1, 0.2];
  const cols = ['#f5b14c', '#a78bfa', '#ff7a9c', '#5cc8ff'];
  let drag = -1, A;
  const wrap = h('div');
  const plot = U.canvas(wrap, 400, draw);
  const sls = raw.map((v, i) => U.slider({ label: names[i].padEnd(8), min: 0, max: 1, step: 0.01, value: v, fmt: x => x.toFixed(2), oninput: x => { raw[i] = x; upd(); } }));
  const wBox = h('div'), zBox = h('div', { class: 'formula', style: { whiteSpace: 'normal' } });
  root.append(h('div', { class: 'w-row' }, h('div', { class: 'w-grow', style: { flex: '1 1 400px' } }, U.card('values (arrastrables) y vector de contexto', wrap)),
    h('div', { class: 'w-col', style: { minWidth: '280px' } }, U.card('pesos de atención (sin normalizar)', h('div', { class: 'w-col' }, sls)), U.card('pesos normalizados αⱼ', wBox), zBox)));
  const wts = () => { const s = U.sum(raw) || 1; return raw.map(v => v / s); };
  function draw(ctx, w, hh) {
    A = U.axes(ctx, w, hh, { x0: -2.5, x1: 2.5, y0: -2.2, y1: 2.2, gridX: 1, gridY: 1, pad: 26 });
    const a = wts();
    ctx.fillStyle = '#3ef0d010'; ctx.strokeStyle = '#3ef0d033'; ctx.beginPath(); V.forEach((v, i) => i ? ctx.lineTo(A.X(v[0]), A.Y(v[1])) : ctx.moveTo(A.X(v[0]), A.Y(v[1]))); ctx.closePath(); ctx.fill(); ctx.stroke();
    V.forEach((v, i) => { ctx.strokeStyle = cols[i] + '88'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(A.X(0), A.Y(0)); ctx.lineTo(A.X(v[0]), A.Y(v[1])); ctx.stroke(); ctx.fillStyle = cols[i]; ctx.beginPath(); ctx.arc(A.X(v[0]), A.Y(v[1]), 7, 0, 7); ctx.fill(); ctx.fillStyle = '#cfe0dc'; ctx.fillText('v · ' + names[i], A.X(v[0]) + 10, A.Y(v[1]) - 8); });
    let p = [0, 0]; ctx.lineWidth = 3;
    V.forEach((v, i) => { const q = [p[0] + a[i] * v[0], p[1] + a[i] * v[1]]; ctx.strokeStyle = cols[i]; ctx.beginPath(); ctx.moveTo(A.X(p[0]), A.Y(p[1])); ctx.lineTo(A.X(q[0]), A.Y(q[1])); ctx.stroke(); p = q; });
    ctx.lineWidth = 1; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(A.X(p[0]), A.Y(p[1]), 8, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 13px var(--mono)'; ctx.fillText('z', A.X(p[0]) + 11, A.Y(p[1]) + 4);
  }
  function upd() {
    const a = wts();
    wBox.innerHTML = ''; wBox.append(U.hbars(a.map((v, i) => ({ label: names[i], v, color: cols[i] })), { max: 1, digits: 2 }));
    const z = [U.sum(a.map((x, i) => x * V[i][0])), U.sum(a.map((x, i) => x * V[i][1]))];
    zBox.innerHTML = `z = ${a.map((x, i) => `<span style="color:${cols[i]}">${x.toFixed(2)}·v${i}</span>`).join(' + ')}<br>= (${z[0].toFixed(2)}, ${z[1].toFixed(2)})`;
    plot.redraw();
  }
  const pos = e => { const r = plot.cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  plot.cv.addEventListener('pointerdown', e => { const [x, y] = pos(e); drag = V.findIndex(v => Math.hypot(A.X(v[0]) - x, A.Y(v[1]) - y) < 16); if (drag >= 0) plot.cv.setPointerCapture(e.pointerId); });
  plot.cv.addEventListener('pointermove', e => { if (drag < 0) return; const [x, y] = pos(e); V[drag] = [U.clamp(A.ix(x), -2.4, 2.4), U.clamp(-2.2 + (A.Y(-2.2) - y) / (A.Y(-2.2) - A.Y(2.2)) * 4.4, -2.1, 2.1)]; upd(); });
  plot.cv.addEventListener('pointerup', () => drag = -1);
  upd();
};

/* ---------------------------------------------------------------- concat + out_proj */
W.concatProj = (root) => {
  const { h } = U;
  const H = 12, hd = 4, D = H * hd;
  const r = U.rng(61);
  const Z = Array.from({ length: H }, () => U.randVec(hd, r));
  const Wo = U.randMat(D, D, r, 1 / Math.sqrt(D));
  let useProj = true, sel = 0;
  const heads = h('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap' } }), cat = h('div'), out = h('div'), contrib = h('div');
  root.append(h('div', { class: 'ctl' }, U.check('aplicar out_proj', true, v => { useProj = v; upd(); })),
    U.card(`salida de cada cabeza (${H} × ${hd}, en GPT-2 12 × 64)`, heads), h('div', { style: { height: '10px' } }),
    U.card(`concatenado · ${D} valores (en GPT-2 768)`, cat), h('div', { style: { height: '10px' } }),
    h('div', { class: 'w-row' }, U.card(useProj ? 'después de out_proj · pasa el mouse' : 'sin out_proj · pasa el mouse', out), U.card('aporte de cada cabeza a la salida seleccionada', contrib)));
  const strip = (vals, colorFn, hov) => { const m = U.matrix([vals], { color: colorFn, text: () => '', cell: 14, onhover: hov }); m.style.gap = '1px'; m.querySelectorAll('.c').forEach(c => c.style.height = '26px'); return m; };
  function upd() {
    const z = Z.flat();
    const y = useProj ? U.matVec(Wo, z) : z;
    heads.innerHTML = '';
    Z.forEach((v, k) => heads.append(h('div', null, h('div', { class: 'small', style: { color: U.PALETTE[k] } }, 'h' + (k + 1)), strip(v, x => U.PALETTE[k] + Math.round(U.clamp(Math.abs(x) / 2, 0.15, 1) * 255).toString(16).padStart(2, '0')))));
    cat.innerHTML = ''; cat.append(strip(z, (x, i, j) => U.PALETTE[Math.floor(j / hd)] + Math.round(U.clamp(Math.abs(x) / 2, 0.15, 1) * 255).toString(16).padStart(2, '0')));
    out.innerHTML = '';
    const so = strip(y, x => U.divColor(x, 2), (i, j) => { if (j >= 0) { sel = j; showC(z); so.clearHL(); so.cells[0][j].classList.add('hl'); } });
    out.append(so); so.cells[0][sel].classList.add('hl');
    showC(z);
  }
  function showC(z) {
    const c = Array.from({ length: H }, (_, k) => useProj ? U.sum(Array.from({ length: hd }, (_, m) => Wo[sel][k * hd + m] * z[k * hd + m])) : (Math.floor(sel / hd) === k ? z[sel] : 0));
    contrib.innerHTML = ''; contrib.append(h('div', { class: 'small muted', style: { marginBottom: '6px' } }, `salida[${sel}]`), U.hbars(c.map((v, k) => ({ label: 'h' + (k + 1), v, color: U.PALETTE[k] })), { digits: 3 }));
    contrib.append(h('p', { class: 'note' }, useProj ? 'Con out_proj cada salida combina información de todas las cabezas.' : 'Sin out_proj cada salida viene de una sola cabeza.'));
  }
  upd();
};

/* ---------------------------------------------------------------- shortcut: gradientes reales */
W.gradFlow = (root) => {
  const { h } = U;
  let L = 5, act = 'gelu', seed = 123, logScale = true;
  const acts = {
    gelu: [U.geluTanh, x => (U.geluTanh(x + 1e-5) - U.geluTanh(x - 1e-5)) / 2e-5],
    sigmoid: [U.sigmoid, x => { const s = U.sigmoid(x); return s * (1 - s); }],
    relu: [U.relu, x => x > 0 ? 1 : 0],
  };
  const plot = U.canvas(h('div'), 300, draw);
  let res;
  root.append(h('div', { class: 'ctl' }, U.slider({ label: 'capas', min: 2, max: 30, value: L, oninput: v => { L = v; upd(); } }),
    U.seg([['gelu', 'GELU'], ['sigmoid', 'sigmoid'], ['relu', 'ReLU']], act, v => { act = v; upd(); }),
    U.button('otros pesos iniciales', () => { seed++; upd(); }), U.check('escala log', true, v => { logScale = v; plot.redraw(); })),
    U.card('media de |∂loss/∂W| por capa · capa 1 = la más cercana a la entrada', plot.cv.parentNode,
      h('div', { class: 'legend' }, h('span', null, h('i', { style: { background: '#ff7a9c' } }), 'sin shortcut'), h('span', null, h('i', { style: { background: '#3ef0d0' } }), 'con shortcut'))),
    h('p', { class: 'note', html: 'Arquitectura del libro: capas Linear(3, 3) + activación y una última Linear(3, 1), entrada [1, 0, −1], objetivo 0 y loss MSE. Con 5 capas y GELU el libro obtiene ≈0.0002 en la primera capa sin shortcut y ≈0.22 con shortcut. Con sigmoid el efecto se ve más fuerte, porque su derivada nunca supera 0.25.' }));
  function run(short) {
    const r = U.rng(seed);
    const [f, df] = acts[act];
    const layers = Array.from({ length: L }, (_, i) => { const out = i === L - 1 ? 1 : 3, b = 1 / Math.sqrt(3); return { W: Array.from({ length: out }, () => Array.from({ length: 3 }, () => r.uniform(-b, b))), bb: Array.from({ length: out }, () => r.uniform(-b, b)) }; });
    let x = [1, 0, -1]; const cache = [];
    layers.forEach((ly, i) => { const z = ly.W.map((w, k) => U.dot(w, x) + ly.bb[k]); const a = z.map(f); const sc = short && i < L - 1; cache.push({ x, z, sc }); x = sc ? x.map((v, k) => v + a[k]) : a; });
    const out = x[0];
    let g = [2 * out];
    const grads = Array(L);
    for (let i = L - 1; i >= 0; i--) {
      const { x: xin, z, sc } = cache[i], ly = layers[i];
      const dz = g.map((v, k) => v * df(z[k]));
      grads[i] = U.mean(ly.W.flatMap((w, k) => w.map((_, m) => Math.abs(dz[k] * xin[m]))));
      const dx = xin.map((_, m) => U.sum(ly.W.map((w, k) => w[m] * dz[k])));
      g = sc ? dx.map((v, m) => v + g[m]) : dx;
    }
    return grads;
  }
  function upd() { res = { no: run(false), yes: run(true) }; plot.redraw(); }
  function draw(ctx, w, hh) {
    if (!res) return;
    const all = [...res.no, ...res.yes].filter(v => v > 0);
    const tr = v => logScale ? Math.log10(Math.max(v, 1e-12)) : v;
    let y0 = logScale ? Math.floor(Math.min(...all.map(tr))) : 0, y1 = logScale ? Math.ceil(Math.max(...all.map(tr))) : Math.max(...all) * 1.1;
    if (y1 <= y0) y1 = y0 + 1;
    const A = U.axes(ctx, w, hh, { x0: 0.5, x1: L + 0.5, y0, y1, gridX: L > 15 ? 2 : 1, gridY: logScale ? 1 : (y1 - y0) / 5, labelX: 'capa', labelY: logScale ? 'log₁₀' : '' });
    const bw = (A.X(1) - A.X(0)) * 0.36;
    [['no', '#ff7a9c', -1], ['yes', '#3ef0d0', 1]].forEach(([k, c, o]) => res[k].forEach((v, i) => {
      const y = tr(v); ctx.fillStyle = c; const x = A.X(i + 1) + o * bw / 2 - bw / 2; ctx.fillRect(x, A.Y(y), bw, A.Y(y0) - A.Y(y));
      if (L <= 10) { ctx.fillStyle = '#cfe0dc'; ctx.font = '10px var(--mono)'; ctx.fillText(v < 0.001 ? v.toExponential(1) : v.toFixed(3), x - 4, A.Y(y) - 4); }
    }));
  }
  upd();
};

/* ---------------------------------------------------------------- feed forward en miniatura */
W.ffNetwork = (root) => {
  const { h } = U;
  const D = 8; let F = 4, useGelu = true, tok = 0;
  const toks = ['gato', 'corre', 'París', 'ayer'];
  const X = toks.map(t => U.randVec(D, U.rng(U.hashStr(t)), 1));
  let W1, b1, W2, b2;
  const mk = () => { const r = U.rng(300 + F); W1 = U.randMat(D * F, D, r, 1 / Math.sqrt(D)); b1 = U.randVec(D * F, r, 0.1); W2 = U.randMat(D, D * F, r, 1 / Math.sqrt(D * F)); b2 = U.randVec(D, r, 0.1); };
  mk();
  const plot = U.canvas(h('div'), 360, draw);
  const tokBox = h('div'), outBars = U.vbars(Array(D).fill(0), { height: 90 }), sts = h('div', { class: 'kv' }), eq = h('p', { class: 'note' });
  let st;
  root.append(h('div', { class: 'ctl' }, h('span', { class: 'muted small' }, 'token'), tokBox,
    U.slider({ label: 'factor de expansión', min: 1, max: 8, step: 1, value: F, fmt: v => '×' + v, oninput: v => { F = v; mk(); upd(); } }),
    U.check('GELU', true, v => { useGelu = v; upd(); })),
    h('div', { class: 'w-row' }, h('div', { class: 'w-grow', style: { flex: '1 1 460px' } }, U.card('entrada (8) → oculta → salida (8)', plot.cv.parentNode)),
      h('div', { class: 'w-col', style: { minWidth: '260px' } }, U.card('salida Δ', outBars), sts, eq)));
  function upd() {
    tokBox.innerHTML = ''; toks.forEach((t, i) => tokBox.append(U.button(t, () => { tok = i; upd(); }, 'btn' + (i === tok ? ' on' : ''))));
    const x = X[tok];
    const pre = U.matVec(W1, x).map((v, i) => v + b1[i]);
    const hid = useGelu ? pre.map(U.geluTanh) : pre;
    const y = U.matVec(W2, hid).map((v, i) => v + b2[i]);
    st = { x, hid, y };
    outBars.set(y, { range: 2.5, colors: ['#ff7a9c'] });
    const on = hid.filter(v => v > 0.3).length;
    const p = 768 * 768 * F * 2 + 768 * F + 768;
    sts.innerHTML = '';
    sts.append(U.stat('neuronas ocultas', D * F), U.stat('activas (> 0.3)', `${on}`), U.stat(`params reales con ×${F}`, U.fmtBig(p)));
    if (!useGelu) {
      const M = U.matMul(W2, W1); const bM = U.matVec(W2, b1).map((v, i) => v + b2[i]);
      const y2 = U.matVec(M, x).map((v, i) => v + bM[i]);
      const d = Math.max(...y.map((v, i) => Math.abs(v - y2[i])));
      eq.innerHTML = `Sin GELU, la red completa equivale a una sola matriz M = W₂·W₁ de 8 × 8. Diferencia con calcular M·x directamente: <b>${d.toExponential(1)}</b>. Las ${D * F} neuronas ocultas no aportan nada.`;
    } else eq.innerHTML = 'Con GELU, cada token enciende un conjunto distinto de neuronas ocultas. Cambia de token y compara.';
    plot.redraw();
  }
  function draw(ctx, w, hh) {
    if (!st) return;
    const Hn = D * F, xs = [70, w / 2, w - 70];
    const ys = n => Array.from({ length: n }, (_, i) => 20 + (hh - 40) * (n === 1 ? 0.5 : i / (n - 1)));
    const yi = ys(D), yh = ys(Hn), yo = ys(D);
    const maxW1 = 1.2, maxH = Math.max(1e-6, ...st.hid.map(Math.abs));
    for (let j = 0; j < Hn; j++) {
      const a = Math.abs(st.hid[j]) / maxH;
      for (let i = 0; i < D; i++) { const wv = W1[j][i]; ctx.strokeStyle = (wv > 0 ? 'rgba(255,159,67,' : 'rgba(72,160,255,') + (Math.min(1, Math.abs(wv) / maxW1) * 0.25 * (0.2 + a)) + ')'; ctx.beginPath(); ctx.moveTo(xs[0], yi[i]); ctx.lineTo(xs[1], yh[j]); ctx.stroke(); }
      for (let o = 0; o < D; o++) { const wv = W2[o][j]; ctx.strokeStyle = (wv > 0 ? 'rgba(255,159,67,' : 'rgba(72,160,255,') + (Math.min(1, Math.abs(wv) * 2) * 0.35 * a) + ')'; ctx.beginPath(); ctx.moveTo(xs[1], yh[j]); ctx.lineTo(xs[2], yo[o]); ctx.stroke(); }
    }
    const node = (x, y, v, R, max) => { ctx.fillStyle = U.divColor(v, max); ctx.strokeStyle = '#2e4c46'; ctx.beginPath(); ctx.arc(x, y, R, 0, 7); ctx.fill(); ctx.stroke(); };
    st.x.forEach((v, i) => node(xs[0], yi[i], v, 8, 2));
    st.hid.forEach((v, j) => node(xs[1], yh[j], v, Math.max(2.5, Math.min(7, 160 / Hn)), maxH));
    st.y.forEach((v, i) => node(xs[2], yo[i], v, 8, 2));
    ctx.fillStyle = '#8da39e'; ctx.font = '11px var(--mono)';
    ctx.fillText('x · 8', xs[0] - 50, 14); ctx.fillText(`GELU(W₁x+b₁) · ${Hn}`, xs[1] - 60, 12); ctx.fillText('Δ · 8', xs[2] + 14, 14);
  }
  upd();
};

/* ---------------------------------------------------------------- capa lineal */
W.linearLab = (root, ctx, opts) => {
  const { h } = U;
  const up = opts.dir !== 'down';
  const nin = up ? 4 : 12, nout = up ? 12 : 4;
  const r = U.rng(up ? 71 : 72);
  const Wm = U.randMat(nout, nin, r, 1 / Math.sqrt(nin) * 1.4), b = U.randVec(nout, r, 0.15);
  let x = up ? [0.8, -0.5, 1.2, 0.1] : U.randVec(nin, U.rng(5), 1.2).map(U.geluTanh);
  let sel = 0, seed = 5;
  const inBox = h('div', { class: 'w-col' }), mBox = h('div'), calc = h('div', { class: 'formula', style: { whiteSpace: 'normal' } }), cBox = h('div');
  root.append(h('div', { class: 'w-row' },
    U.card('entrada x · ' + nin, inBox, up ? null : U.button('otra entrada', () => { seed++; x = U.randVec(nin, U.rng(seed), 1.2).map(U.geluTanh); upd(); })),
    U.card(`W [${nout} × ${nin}] · b · salida = W·x + b`, mBox),
    h('div', { class: 'w-col w-grow' }, calc, U.card('aporte de cada entrada a la salida seleccionada', cBox))));
  if (up) x.forEach((v, i) => inBox.append(U.slider({ label: 'x' + i, min: -2, max: 2, step: 0.01, value: v, width: 120, fmt: a => a.toFixed(2), oninput: a => { x[i] = a; upd(); } })));
  function upd() {
    const y = U.matVec(Wm, x).map((v, i) => v + b[i]);
    if (!up) { inBox.innerHTML = ''; const m = U.matrix(x.map(v => [v]), { rowLabels: x.map((_, i) => 'h' + i), color: v => U.divColor(v, 1.5), cell: 46 }); inBox.append(m, h('div', { class: 'small muted' }, 'activaciones después de GELU')); }
    mBox.innerHTML = '';
    const M = Wm.map((row, i) => [...row, b[i], y[i]]);
    const m = U.matrix(M, { rowLabels: y.map((_, i) => 'y' + i), colLabels: [...x.map((_, j) => 'w' + j), 'b', 'y'], cell: up ? 44 : 34,
      color: (v, i, j) => j === nin + 1 ? U.divColor(v, 2) : j === nin ? '#13221f' : U.divColor(v, 1.2), text: (v, i, j) => U.fmt(v, up || j >= nin ? 2 : 1),
      onhover: (i) => { if (i >= 0) { sel = i; mark(); } } });
    mBox.append(m);
    const mark = () => {
      m.clearHL(); m.cells[sel].forEach(c => c.classList.add('hl'));
      calc.innerHTML = `y${sel} = ` + x.map((v, j) => `${U.fmt(v, 2)}·${U.fmt(Wm[sel][j], 2)}`).slice(0, up ? nin : 6).join(' + ') + (up ? '' : ' + …') + ` + ${U.fmt(b[sel], 2)} = <b>${U.fmt(y[sel], 3)}</b>`;
      cBox.innerHTML = ''; cBox.append(U.hbars(x.map((v, j) => ({ label: (up ? 'x' : 'h') + j, v: v * Wm[sel][j], color: v * Wm[sel][j] >= 0 ? '#ff9f43' : '#48a0ff' })), { digits: 3 }));
    };
    mark();
  }
  upd();
};

/* ---------------------------------------------------------------- GELU */
W.geluPlot = (root) => {
  const { h } = U;
  const show = { gelu: true, tanh: true, relu: true, deriv: false, phi: false };
  let hx = null;
  const plot = U.canvas(h('div'), 380, draw);
  const read = h('div', { class: 'kv' });
  let maxd = 0; for (let x = -6; x <= 6; x += 0.001) maxd = Math.max(maxd, Math.abs(U.geluExact(x) - U.geluTanh(x)));
  root.append(h('div', { class: 'ctl' }, U.check('GELU exacta (erf)', true, v => { show.gelu = v; plot.redraw(); }), U.check('aproximación tanh', true, v => { show.tanh = v; plot.redraw(); }),
    U.check('ReLU', true, v => { show.relu = v; plot.redraw(); }), U.check('derivadas', false, v => { show.deriv = v; plot.redraw(); }), U.check('Φ(x)', false, v => { show.phi = v; plot.redraw(); })),
    U.card('pasa el mouse sobre la gráfica', plot.cv.parentNode,
      h('div', { class: 'legend' }, h('span', null, h('i', { style: { background: '#3ef0d0' } }), 'GELU'), h('span', null, h('i', { style: { background: '#f5b14c' } }), 'tanh approx'), h('span', null, h('i', { style: { background: '#ff7a9c' } }), 'ReLU'), h('span', null, h('i', { style: { background: '#a78bfa' } }), 'Φ(x)'))),
    read, h('p', { class: 'note' }, `Diferencia máxima entre la GELU exacta y la aproximación con tanh en [−6, 6]: ${maxd.toExponential(2)}.`));
  let A;
  const dG = x => U.Phi(x) + x * Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI);
  function curve(ctx, f, c, dash) { ctx.strokeStyle = c; ctx.lineWidth = 2.2; ctx.setLineDash(dash || []); ctx.beginPath(); for (let i = 0; i <= 400; i++) { const x = -4 + 8 * i / 400; const y = f(x); i ? ctx.lineTo(A.X(x), A.Y(y)) : ctx.moveTo(A.X(x), A.Y(y)); } ctx.stroke(); ctx.setLineDash([]); ctx.lineWidth = 1; }
  function draw(ctx, w, hh) {
    A = U.axes(ctx, w, hh, { x0: -4, x1: 4, y0: -1, y1: 3.5, gridX: 1, gridY: 0.5 });
    if (show.phi) curve(ctx, U.Phi, '#a78bfa');
    if (show.relu) curve(ctx, U.relu, '#ff7a9c');
    if (show.gelu) curve(ctx, U.geluExact, '#3ef0d0');
    if (show.tanh) curve(ctx, U.geluTanh, '#f5b14c', [6, 5]);
    if (show.deriv) { curve(ctx, dG, '#3ef0d088', [2, 3]); curve(ctx, x => x > 0 ? 1 : 0, '#ff7a9c88', [2, 3]); }
    ctx.fillStyle = '#3ef0d0'; ctx.beginPath(); ctx.arc(A.X(-0.7518), A.Y(U.geluExact(-0.7518)), 4, 0, 7); ctx.fill();
    if (hx !== null) {
      ctx.strokeStyle = '#ffffff44'; ctx.beginPath(); ctx.moveTo(A.X(hx), A.Y(-1)); ctx.lineTo(A.X(hx), A.Y(3.5)); ctx.stroke();
      [[U.geluExact, '#3ef0d0'], [U.relu, '#ff7a9c']].forEach(([f, c]) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(A.X(hx), A.Y(f(hx)), 5, 0, 7); ctx.fill(); });
    }
  }
  plot.cv.addEventListener('mousemove', e => {
    const r = plot.cv.getBoundingClientRect(); hx = U.clamp(A.ix(e.clientX - r.left), -4, 4); plot.redraw();
    read.innerHTML = '';
    read.append(U.stat('x', hx.toFixed(2)), U.stat('GELU', U.geluExact(hx).toFixed(4)), U.stat('tanh approx', U.geluTanh(hx).toFixed(4)), U.stat('ReLU', U.relu(hx).toFixed(4)), U.stat('Φ(x)', U.Phi(hx).toFixed(4)), U.stat("GELU'", dG(hx).toFixed(4)));
  });
  plot.cv.addEventListener('mouseleave', () => { hx = null; plot.redraw(); });
};

/* ---------------------------------------------------------------- siguiente token */
W.nextToken = (root) => {
  const { h } = U;
  const vocab = ['forward', 'ahead', 'closer', 'toward', 'to', 'through', 'back', 'up', 'home', 'and', 'the', '.'];
  const logits = [6.1, 4.8, 4.2, 3.9, 3.5, 3.1, 2.6, 2.4, 1.9, 1.5, 1.2, 0.8];
  let mode = 'greedy', T = 1, K = 12, seed = 1, picked = null, hist = null;
  const ctxRow = ['Every', 'effort', 'moves', 'you'];
  const grid = h('div'), pBox = h('div'), res = h('div', { style: { minHeight: '40px' } });
  root.append(
    U.card('logits [1, 4, 50257] → nos quedamos con la última fila', grid),
    h('div', { class: 'ctl', style: { marginTop: '12px' } }, U.seg([['greedy', 'argmax (greedy)'], ['sample', 'muestreo']], mode, v => { mode = v; picked = null; hist = null; upd(); }),
      U.slider({ label: 'temperatura', min: 0.1, max: 3, step: 0.05, value: T, fmt: v => v.toFixed(2), oninput: v => { T = v; hist = null; upd(); } }),
      U.slider({ label: 'top-k', min: 1, max: 12, value: K, oninput: v => { K = v; hist = null; upd(); } }),
      U.button('elegir siguiente token', () => { pick(); }, 'btn pri'), U.button('muestrear 500 veces', () => { histo(); })),
    h('div', { class: 'w-row' }, U.card('probabilidades sobre un vocabulario reducido', pBox), U.card('resultado', res)));
  function probs() {
    const idx = logits.map((v, i) => i).sort((a, b) => logits[b] - logits[a]).slice(0, K);
    const z = logits.map((v, i) => idx.includes(i) ? v : -Infinity);
    return U.softmax(z, mode === 'greedy' ? 1 : T);
  }
  function sample(p, r) { let u = r(), c = 0; for (let i = 0; i < p.length; i++) { c += p[i]; if (u < c) return i; } return p.length - 1; }
  function pick() { const p = probs(); seed++; picked = mode === 'greedy' ? p.indexOf(Math.max(...p)) : sample(p, U.rng(seed * 7919)); upd(); }
  function histo() { if (mode === 'greedy') { mode = 'sample'; } const p = probs(); const r = U.rng(seed++ * 31); hist = Array(vocab.length).fill(0); for (let i = 0; i < 500; i++) hist[sample(p, r)]++; upd(); }
  function upd() {
    grid.innerHTML = '';
    const rows = ctxRow.map((w, i) => Array.from({ length: 14 }, (_, j) => i === 3 && j < 12 ? logits[j] / 6 : U.rng(i * 50 + j)() * 1.4 - 0.4));
    const m = U.matrix(rows, { rowLabels: ctxRow.map((w, i) => `pos ${i} · "${w}"`), colLabels: [...vocab.slice(0, 12).map(v => v.slice(0, 5)), '…', '…'], color: (v, i) => U.divColor(v, 1.2), text: (v, i, j) => j >= 12 ? '…' : '', cell: 38 });
    m.cells[3].forEach(c => c.classList.add('hl'));
    grid.append(m, h('p', { class: 'note' }, 'La fila de "you" predice lo que viene después de "Every effort moves you". Las otras filas predicen el token siguiente a cada posición anterior, útiles durante el entrenamiento.'));
    const p = probs();
    pBox.innerHTML = '';
    pBox.append(U.hbars(vocab.map((w, i) => ({ label: `${w.padEnd(8)} ${logits[i].toFixed(1)}`, v: p[i], color: i === picked ? '#ffd166' : p[i] > 0 ? '#3ef0d0' : '#333' })), { max: 1, pct: true }));
    res.innerHTML = '';
    if (picked !== null) res.append(h('div', { class: 'fadein', style: { fontSize: '18px' } }, h('span', { class: 'muted' }, ctxRow.join(' ') + ' '), h('b', { style: { color: '#ffd166' } }, vocab[picked])));
    if (hist) res.append(h('div', { style: { marginTop: '10px' } }, h('div', { class: 'small muted' }, '500 muestras'), U.hbars(vocab.map((w, i) => ({ label: w, v: hist[i] / 500, color: '#f5b14c' })), { max: 1, pct: true })));
    if (!res.childNodes.length) res.append(h('p', { class: 'note' }, mode === 'greedy' ? 'Greedy siempre elige el mismo token, el de mayor probabilidad.' : 'Con muestreo cada click puede dar un token distinto. Baja la temperatura o el top-k para hacerlo más predecible.'));
  }
  upd();
};

/* ---------------------------------------------------------------- logits como producto punto */
W.logitsDot = (root) => {
  const { h } = U;
  const vocab = ['gato', 'perro', 'come', 'duerme', 'casa', 'pescado', 'el', '.'];
  const D = 6;
  const Wo = U.randMat(vocab.length, D, U.rng(88), 1);
  const hv = [0.8, -0.4, 1.1, 0.2, -0.6, 0.5];
  let tie = false;
  const sls = hv.map((v, i) => U.slider({ label: 'h' + i, min: -2, max: 2, step: 0.01, value: v, width: 110, fmt: a => a.toFixed(2), oninput: a => { hv[i] = a; upd(); } }));
  const mBox = h('div'), rank = h('div'), tieBox = h('div');
  root.append(h('div', { class: 'ctl' }, U.check('weight tying (out_head.weight = tok_emb.weight)', false, v => { tie = v; upd(); })),
    h('div', { class: 'w-row' }, U.card('h · vector final del token', h('div', { class: 'w-col' }, sls)), U.card('W_out · una fila por token', mBox), h('div', { class: 'w-col w-grow' }, U.card('ranking de logits', rank), tieBox)));
  function upd() {
    const lg = Wo.map(r => U.dot(r, hv));
    mBox.innerHTML = '';
    const M = Wo.map((r, i) => [...r, lg[i]]);
    const m = U.matrix(M, { rowLabels: vocab, colLabels: [...hv.map((_, j) => 'd' + j), 'h·w'], cell: 42, color: (v, i, j) => j === D ? U.divColor(v, 4) : U.divColor(v, 2), text: v => U.fmt(v, 2) });
    const best = lg.indexOf(Math.max(...lg)); m.cells[best].forEach(c => c.classList.add('hl'));
    mBox.append(m);
    const ord = lg.map((v, i) => i).sort((a, b) => lg[b] - lg[a]);
    rank.innerHTML = ''; rank.append(U.hbars(ord.map(i => ({ label: vocab[i], v: lg[i], color: lg[i] >= 0 ? '#3ef0d0' : '#48a0ff' })), { digits: 2 }));
    tieBox.innerHTML = tie
      ? '<div class="w-card"><h4>weight tying</h4><p class="note">Esta misma matriz sería también <code>tok_emb</code>. La fila de "gato" serviría para representar "gato" a la entrada y para puntuarlo a la salida. El modelo pasa de 163 009 536 a 124 412 160 parámetros.</p></div>'
      : '<div class="w-card"><h4>matrices separadas</h4><p class="note"><code>tok_emb</code> y <code>out_head</code> tienen cada una 38 597 376 parámetros. Es la opción que usa el libro.</p></div>';
  }
  upd();
};

/* ---------------------------------------------------------------- bucle de generación */
W.generationLoop = (root) => {
  const { h } = U;
  const toks = CORPUS_ES.replace(/\./g, ' .').split(/\s+/).filter(Boolean);
  const vocab = [...new Set(toks)];
  const uni = new Map(), bi = new Map(), tri = new Map();
  const inc = (m, k, w) => { if (!m.has(k)) m.set(k, new Map()); const mm = m.get(k); mm.set(w, (mm.get(w) || 0) + 1); };
  toks.forEach((w, i) => { uni.set(w, (uni.get(w) || 0) + 1); if (i > 0) inc(bi, toks[i - 1], w); if (i > 1) inc(tri, toks[i - 2] + ' ' + toks[i - 1], w); });
  function dist(ctxT) {
    const a = ctxT[ctxT.length - 2], b = ctxT[ctxT.length - 1];
    const src = tri.get(a + ' ' + b) || bi.get(b) || null;
    const base = src || uni;
    const logit = vocab.map(w => Math.log(((src ? base.get(w) : uni.get(w)) || 0) + 0.05));
    return { logit, used: tri.has(a + ' ' + b) ? 'trigrama' : bi.has(b) ? 'bigrama' : 'unigrama' };
  }
  let seq, mode = 'greedy', T = 1, K = 5, C = 4, seed = 3, last = null;
  const inp = h('input', { class: 'w-in', value: 'el gato', style: { width: '200px' } });
  const seqBox = h('div', { style: { lineHeight: '2.3', minHeight: '50px' } }), cand = h('div'), log = h('div', { class: 'mono small', style: { maxHeight: '160px', overflow: 'auto' } });
  const reset = () => { seq = inp.value.trim().toLowerCase().split(/\s+/).filter(Boolean); if (!seq.length) seq = ['el']; last = null; log.innerHTML = ''; upd(); };
  function stepOnce() {
    const ctxT = seq.slice(-C);
    const { logit, used } = dist(ctxT);
    const idx = logit.map((v, i) => i).sort((a, b) => logit[b] - logit[a]).slice(0, mode === 'greedy' ? 1 : K);
    const z = logit.map((v, i) => idx.includes(i) ? v : -Infinity);
    const p = U.softmax(z, mode === 'greedy' ? 1 : T);
    let ch;
    if (mode === 'greedy') ch = idx[0]; else { const r = U.rng(seed++ * 104729); let u = r(), c = 0; ch = p.length - 1; for (let i = 0; i < p.length; i++) { c += p[i]; if (u < c) { ch = i; break; } } }
    const full = U.softmax(logit, mode === 'greedy' ? 1 : T);
    last = { full, ch, used, ctxT };
    seq.push(vocab[ch]);
    log.prepend(h('div', null, h('span', { class: 'muted' }, `[${ctxT.join(' ')}] → `), h('b', null, vocab[ch]), h('span', { class: 'muted' }, `  (${used})`)));
  }
  root.append(h('div', { class: 'ctl' }, h('span', { class: 'muted small' }, 'prompt'), inp, U.button('reiniciar', reset),
    U.slider({ label: 'context_size', min: 2, max: 8, value: C, oninput: v => { C = v; upd(); } })),
    h('div', { class: 'ctl' }, U.seg([['greedy', 'greedy (argmax)'], ['sample', 'muestreo']], mode, v => { mode = v; }),
      U.slider({ label: 'temperatura', min: 0.2, max: 3, step: 0.1, value: T, fmt: v => v.toFixed(1), oninput: v => { T = v; } }),
      U.slider({ label: 'top-k', min: 1, max: 15, value: K, oninput: v => { K = v; } }),
      U.button('paso', () => { stepOnce(); upd(); }, 'btn pri'), U.button('10 pasos', () => { for (let i = 0; i < 10; i++) stepOnce(); upd(); })),
    U.card('idx · la ventana resaltada es idx[:, -context_size:]', seqBox),
    h('div', { class: 'w-row', style: { marginTop: '12px' } }, U.card('probabilidades del último paso (top 8)', cand), U.card('historial', log)),
    h('p', { class: 'note', html: 'El "modelo" aquí es una tabla de conteos de tríos y pares de palabras del corpus del tokenizer, con un pequeño suavizado. Solo mira las dos últimas palabras de la ventana. Un GPT mira la ventana completa con atención, pero el bucle de generación es idéntico.' }));
  function upd() {
    seqBox.innerHTML = '';
    seq.forEach((w, i) => { const inW = i >= seq.length - C; const isNew = last && i === seq.length - 1; seqBox.append(h('span', { class: 'tok', style: { opacity: inW ? 1 : 0.35, background: isNew ? '#ffd16633' : inW ? '#3ef0d022' : '#0d1c1a', borderColor: isNew ? '#ffd166' : inW ? '#3ef0d066' : '#ffffff1a' } }, h('span', null, w), h('span', { class: 'id' }, i))); });
    cand.innerHTML = '';
    if (last) { const ord = last.full.map((v, i) => i).sort((a, b) => last.full[b] - last.full[a]).slice(0, 8); cand.append(U.hbars(ord.map(i => ({ label: vocab[i], v: last.full[i], color: i === last.ch ? '#ffd166' : '#3ef0d0' })), { max: 1, pct: true })); }
    else cand.append(h('p', { class: 'note' }, 'Pulsa "paso" para generar el primer token.'));
  }
  reset();
};
