/* Laboratorios: modelo completo, tokenizer, embeddings, dropout y bloque. */
const W = {};

/* ---------------------------------------------------------------- BPE de juguete */
const BPE = (() => {
  const SP = '␣';
  const split = text => text.match(/ ?[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+| ?\d+| ?[^\sA-Za-z\dÁÉÍÓÚÜÑáéíóúüñ]+|\s+/g) || [];
  const chars = w => [...w].map(c => c === ' ' ? SP : c);
  const key = (a, b) => a + '\u0001' + b;
  function counts(corpus) { const m = new Map(); split(corpus).forEach(w => m.set(w, (m.get(w) || 0) + 1)); return m; }
  function initState(corpus) { const wc = counts(corpus); return { words: [...wc.entries()].map(([w, f]) => ({ w, f, s: chars(w) })), merges: [] }; }
  function pairCounts(st) {
    const pc = new Map();
    st.words.forEach(({ s, f }) => { for (let i = 0; i < s.length - 1; i++) { const k = key(s[i], s[i + 1]); pc.set(k, (pc.get(k) || 0) + f); } });
    return [...pc.entries()].sort((a, b) => b[1] - a[1]);
  }
  function applyMerge(s, a, b) { const out = []; for (let i = 0; i < s.length; i++) { if (i < s.length - 1 && s[i] === a && s[i + 1] === b) { out.push(a + b); i++; } else out.push(s[i]); } return out; }
  function step(st) {
    const pc = pairCounts(st); if (!pc.length || pc[0][1] < 2) return null;
    const [k, n] = pc[0]; const [a, b] = k.split('\u0001');
    st.merges.push({ a, b, n });
    st.words.forEach(w => w.s = applyMerge(w.s, a, b));
    return { a, b, n };
  }
  function train(corpus, max) { const st = initState(corpus); for (let i = 0; i < max; i++) if (!step(st)) break; return st.merges; }
  function encode(text, merges) {
    const rank = new Map(merges.map((m, i) => [key(m.a, m.b), i]));
    const out = [];
    split(text).forEach(w => {
      let s = chars(w);
      while (s.length > 1) {
        let best = -1, br = Infinity;
        for (let i = 0; i < s.length - 1; i++) { const r = rank.get(key(s[i], s[i + 1])); if (r !== undefined && r < br) { br = r; best = i; } }
        if (best < 0) break;
        s = [...s.slice(0, best), s[best] + s[best + 1], ...s.slice(best + 2)];
      }
      s.forEach(t => out.push(t));
    });
    const idOf = new Map(merges.map((m, i) => [m.a + m.b, 256 + i]));
    return out.map(t => ({ t, id: idOf.get(t) ?? (t.length === 1 ? (t === SP ? 32 : Math.min(255, t.codePointAt(0))) : -1) }));
  }
  return { split, initState, pairCounts, step, train, encode, SP };
})();
const CORPUS_ES = 'el gato come pescado. la gata come pescado. el perro come carne. los gatos comen y los perros comen. el gato duerme en la casa. la casa es grande. el perro duerme en el jardín. los niños comen en la casa grande. la gata duerme. los perros duermen en el jardín grande.';

function tokChip(t, i, extra = {}) {
  const c = U.PALETTE[i % U.PALETTE.length];
  return U.h('span', Object.assign({ class: 'tok', style: { background: c + '22', borderColor: c + '66' } }, extra), U.h('span', null, t.t), U.h('span', { class: 'id' }, t.id));
}

/* ---------------------------------------------------------------- GPT: calculadora */
W.paramCalc = (root, ctx) => {
  const { h } = U;
  const cfg = { d: 768, L: 12, H: 12, V: 50257, C: 1024, tie: false, qkvb: false, b: 2, T: 4 };
  const presets = [['GPT-2 small', 768, 12, 12], ['medium', 1024, 24, 16], ['large', 1280, 36, 20], ['XL', 1600, 48, 25]];
  const segs = [
    ['tok_emb', 'embed', 'tok_emb'], ['pos_emb', 'embed', 'pos_emb'], ['atención', 'attn', 'mha'], ['feed forward', 'ff', 'ff'], ['layer norms', 'norm', 'layernorm'], ['out_head', 'out', 'out_head']];
  const colors = { tok_emb: '#a78bfa', pos_emb: '#c3aed6', 'atención': '#f5b14c', 'feed forward': '#ff7a9c', 'layer norms': '#5cc8ff', out_head: '#3ef0d0' };
  const total = U.stat('parámetros', ''), mem = U.stat('float32', ''), mem16 = U.stat('bf16', ''), perBlock = U.stat('por bloque', ''), headDim = U.stat('head_dim', '');
  total.val.style.fontSize = '22px';
  const bar = h('div', { class: 'stackbar' }), legend = h('div', { class: 'legend', style: { marginTop: '8px' } });
  const warn = h('div', { class: 'note' });
  const sl = {
    d: U.slider({ label: 'emb_dim', min: 64, max: 2048, step: 64, value: cfg.d, oninput: v => { cfg.d = v; upd(); } }),
    L: U.slider({ label: 'n_layers', min: 1, max: 48, value: cfg.L, oninput: v => { cfg.L = v; upd(); } }),
    H: U.slider({ label: 'n_heads', min: 1, max: 32, value: cfg.H, oninput: v => { cfg.H = v; upd(); } }),
    V: U.slider({ label: 'vocab_size', min: 1000, max: 128000, step: 1, value: cfg.V, fmt: U.fmtInt, oninput: v => { cfg.V = v; upd(); } }),
    C: U.slider({ label: 'context_length', min: 128, max: 8192, step: 128, value: cfg.C, oninput: v => { cfg.C = v; upd(); } }),
  };
  const tie = U.check('weight tying (compartir tok_emb y out_head)', false, v => { cfg.tie = v; upd(); });
  const qkvb = U.check('qkv_bias', false, v => { cfg.qkvb = v; upd(); });
  const pre = h('div', { class: 'ctl' }, h('span', { class: 'muted small' }, 'presets'), presets.map(([n, d, L, H]) => U.button(n, () => { Object.assign(cfg, { d, L, H, V: 50257, C: 1024 }); for (const k of ['d', 'L', 'H', 'V', 'C']) sl[k].set(cfg[k]); upd(); })));
  const shapesBox = h('div', { class: 'flowline' }), attnMem = h('div', { class: 'note' });
  const bS = U.slider({ label: 'batch', min: 1, max: 16, value: 2, oninput: v => { cfg.b = v; upd(); } });
  const tS = U.slider({ label: 'seq_len', min: 1, max: 1024, value: 4, oninput: v => { cfg.T = Math.min(v, cfg.C); upd(); } });

  root.append(
    h('div', { class: 'w-row' },
      U.card('Configuración', pre, h('div', { class: 'w-col' }, sl.d, sl.L, sl.H, sl.V, sl.C, h('div', { class: 'ctl' }, tie, qkvb)), warn),
      h('div', { class: 'w-col w-grow' },
        U.card('Tamaño', h('div', { class: 'kv' }, total, perBlock, headDim, mem, mem16), h('div', { style: { marginTop: '12px' } }, bar), legend),
        U.card('Formas a lo largo del forward', h('div', { class: 'ctl' }, bS, tS), shapesBox, attnMem))));

  function upd() {
    const { d, L, H, V, C, b } = cfg; const T = Math.min(cfg.T, C);
    const p = {
      tok_emb: V * d, pos_emb: C * d,
      'atención': L * (3 * d * d + (cfg.qkvb ? 3 * d : 0) + d * d + d),
      'feed forward': L * (d * 4 * d + 4 * d + 4 * d * d + d),
      'layer norms': L * 4 * d + 2 * d,
      out_head: cfg.tie ? 0 : V * d,
    };
    const tot = U.sum(Object.values(p));
    total.set(U.fmtInt(tot)); perBlock.set(U.fmtBig(p['atención'] / L + p['feed forward'] / L + 4 * d));
    headDim.set(d % H === 0 ? String(d / H) : '—');
    mem.set((tot * 4 / 1024 ** 2).toFixed(1) + ' MB'); mem16.set((tot * 2 / 1024 ** 2).toFixed(1) + ' MB');
    warn.innerHTML = d % H ? `<span class="hl-bad">emb_dim (${d}) no es divisible por n_heads (${H}). El <code>assert</code> de MultiHeadAttention fallaría.</span>` : `Cada cabeza trabaja con ${d / H} dimensiones.`;
    bar.innerHTML = ''; legend.innerHTML = '';
    segs.forEach(([name, , node]) => {
      const v = p[name]; if (!v) return;
      const seg = h('div', { title: `${name}: ${U.fmtInt(v)} (${(v / tot * 100).toFixed(1)}%)`, style: { flexGrow: v, background: colors[name] }, onclick: () => ctx.go(node) });
      bar.append(seg);
      legend.append(h('span', { class: 'clk', onclick: () => ctx.go(node) }, h('i', { style: { background: colors[name] } }), `${name} ${(v / tot * 100).toFixed(1)}%`));
    });
    const st = [['ids', `[${b}, ${T}]`], ['tok_emb', `[${b}, ${T}, ${d}]`], ['+ pos_emb', `[${T}, ${d}]`], [`${L} × bloque`, `[${b}, ${T}, ${d}]`], ['Q·Kᵀ', `[${b}, ${H}, ${T}, ${T}]`], ['FF oculto', `[${b}, ${T}, ${4 * d}]`], ['logits', `[${b}, ${T}, ${U.fmtInt(V)}]`]];
    shapesBox.innerHTML = '';
    st.forEach(([k, s], i) => { if (i) shapesBox.append(h('span', { class: 'ar' }, '→')); shapesBox.append(h('span', { class: 'st' }, h('span', { class: 'muted' }, k + ' '), s)); });
    const am = b * H * T * T * 4, lg = b * T * V * 4;
    attnMem.innerHTML = `Solo la matriz de pesos de atención de <b>un</b> bloque ocupa ${fmtBytes(am)} en float32, y crece con T². Los logits ocupan ${fmtBytes(lg)}.`;
  }
  const fmtBytes = x => x > 1024 ** 3 ? (x / 1024 ** 3).toFixed(2) + ' GB' : x > 1024 ** 2 ? (x / 1024 ** 2).toFixed(1) + ' MB' : (x / 1024).toFixed(1) + ' KB';
  upd();
};

/* ---------------------------------------------------------------- Tokenizer */
W.tokenizerDemo = (root) => {
  const { h } = U;
  const merges = BPE.train(CORPUS_ES, 120);
  let nUse = merges.length;
  const book = [{ t: 'Every', id: 6109 }, { t: ' effort', id: 3626 }, { t: ' moves', id: 6100 }, { t: ' you', id: 345 }];
  const inp = h('input', { class: 'w-in', value: 'los gatos comen en el jardín y los gatitos inventaron una cosa', style: { width: '100%' } });
  const out = h('div', { style: { minHeight: '60px' } });
  const sts = { c: U.stat('caracteres', ''), t: U.stat('tokens', ''), r: U.stat('chars/token', ''), v: U.stat('vocabulario', '') };
  const ms = U.slider({ label: 'merges usados', min: 0, max: merges.length, value: nUse, width: 220, oninput: v => { nUse = v; upd(); } });
  inp.addEventListener('input', upd);
  root.append(
    U.card('GPT-2 real (tiktoken)', h('div', null, book.map((t, i) => tokChip({ t: t.t.replace(' ', '␣'), id: t.id }, i))),
      h('p', { class: 'note' }, 'El espacio forma parte del token. "Every" va sin espacio porque es el inicio del texto.')),
    h('div', { style: { height: '12px' } }),
    U.card('BPE de juguete entrenado con un corpus en español', inp, h('div', { class: 'ctl', style: { marginTop: '10px' } }, ms),
      out, h('div', { class: 'kv', style: { marginTop: '10px' } }, Object.values(sts)),
      h('p', { class: 'note', html: 'Los IDs menores a 256 son bytes (caracteres sueltos). Los de 256 en adelante son merges. Baja el slider a 0 para ver la tokenización por caracteres y súbelo para ver cómo se comprimen las palabras frecuentes del corpus. Las palabras que no están en el corpus se parten en pedazos conocidos.' })),
    U.card('Corpus de entrenamiento', h('div', { class: 'small muted mono' }, CORPUS_ES)));
  function upd() {
    const toks = BPE.encode(inp.value, merges.slice(0, nUse));
    out.innerHTML = ''; toks.forEach((t, i) => out.append(tokChip(t, i)));
    sts.c.set(inp.value.length); sts.t.set(toks.length); sts.r.set(toks.length ? (inp.value.length / toks.length).toFixed(2) : '—'); sts.v.set(256 + nUse);
  }
  upd();
};

W.bpeTrainer = (root) => {
  const { h } = U;
  const ta = h('textarea', { class: 'w-in', rows: 3 }, CORPUS_ES);
  let st;
  const wordsBox = h('div'), pairsBox = h('div'), mergesBox = h('div', { class: 'mono small', style: { maxHeight: '220px', overflow: 'auto' } });
  const vs = U.stat('vocabulario', ''), ms = U.stat('merges', ''), ts = U.stat('tokens en el corpus', ''), last = h('div', { class: 'note' });
  const reset = () => { st = BPE.initState(ta.value); last.textContent = 'Corpus partido en caracteres.'; render(); };
  const stepN = n => { let r; for (let i = 0; i < n; i++) { r = BPE.step(st) || r; if (!r) break; } if (r) last.innerHTML = `Último merge: <b class="mono">${r.a}</b> + <b class="mono">${r.b}</b> → <b class="mono">${r.a + r.b}</b> (aparecía ${r.n} veces)`; else last.textContent = 'Ya no quedan pares que aparezcan 2 veces o más.'; render(); };
  root.append(h('div', { class: 'ctl' }, U.button('Siguiente merge', () => stepN(1), 'btn pri'), U.button('× 10', () => stepN(10)), U.button('Reiniciar con este corpus', reset), vs, ms, ts), last,
    h('div', { class: 'grid2', style: { marginTop: '12px' } },
      U.card('Palabras del corpus (frecuencia · segmentación actual)', wordsBox),
      h('div', { class: 'w-col' }, U.card('Pares vecinos más frecuentes', pairsBox), U.card('Merges aprendidos (en orden)', mergesBox))),
    h('div', { style: { height: '12px' } }), U.card('Corpus (edítalo y reinicia)', ta));
  function render() {
    const words = [...st.words].sort((a, b) => b.f - a.f).slice(0, 18);
    wordsBox.innerHTML = '';
    words.forEach(w => wordsBox.append(h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', margin: '2px 0' } },
      h('span', { class: 'mono small muted', style: { width: '28px', textAlign: 'right' } }, '×' + w.f), h('span', null, w.s.map((t, i) => tokChip({ t, id: '' }, i))))));
    const pc = BPE.pairCounts(st).slice(0, 8);
    pairsBox.innerHTML = '';
    pairsBox.append(U.hbars(pc.map(([k, n], i) => ({ label: k.replace('\u0001', ' + '), v: n, color: i ? '#3a6f66' : '#3ef0d0' })), { digits: 0 }));
    mergesBox.innerHTML = st.merges.length ? st.merges.map((m, i) => `<div>${256 + i}: ${m.a} + ${m.b} → <b>${m.a + m.b}</b></div>`).reverse().join('') : '<span class="muted">todavía ninguno</span>';
    vs.set(256 + st.merges.length); ms.set(st.merges.length); ts.set(U.sum(st.words.map(w => w.s.length * w.f)));
  }
  reset();
};

W.specialTokens = (root) => {
  const { h } = U;
  const docs = ['el gato come pescado .', 'Hola , ¿ te gusta el té ?', 'En las terrazas soleadas del palacio .'];
  const seq = [];
  docs.forEach(d => { d.split(' ').forEach(t => seq.push({ t, eot: false })); seq.push({ t: '<|endoftext|>', eot: true }); });
  let i0 = 2, T = 4;
  const seqBox = h('div', { style: { lineHeight: '2.2' } }), pairs = h('div', { class: 'w-col' });
  const sT = U.slider({ label: 'context_length', min: 2, max: 8, value: T, oninput: v => { T = v; i0 = Math.min(i0, seq.length - T - 1); sI.input.max = seq.length - T - 1; upd(); } });
  const sI = U.slider({ label: 'posición de la ventana', min: 0, max: seq.length - T - 1, value: i0, width: 260, oninput: v => { i0 = v; upd(); } });
  root.append(h('div', { class: 'ctl' }, sT, sI),
    U.card('Tres documentos concatenados (tokens simplificados por palabra)', seqBox,
      h('div', { class: 'legend', style: { marginTop: '6px' } }, h('span', null, h('i', { style: { background: '#3ef0d0' } }), 'x = entrada'), h('span', null, h('i', { style: { background: '#f5b14c' } }), 'y = objetivo (x corrido 1)'), h('span', null, h('i', { style: { background: '#ff7a9c' } }), '<|endoftext|> · id 50256'))),
    h('div', { style: { height: '12px' } }), U.card('Lo que aprende el modelo con esta ventana', pairs));
  function upd() {
    seqBox.innerHTML = '';
    seq.forEach((s, i) => {
      const inX = i >= i0 && i < i0 + T, inY = i >= i0 + 1 && i < i0 + T + 1;
      const e = h('span', { class: 'tok', style: { background: s.eot ? '#ff7a9c33' : '#0d1c1a', borderColor: s.eot ? '#ff7a9c' : '#ffffff1a' } }, h('span', null, s.t), h('span', { class: 'id' }, s.eot ? '50256' : i));
      if (inX) e.style.boxShadow = 'inset 0 3px 0 #3ef0d0';
      if (inY) e.style.boxShadow = (inX ? 'inset 0 3px 0 #3ef0d0,' : '') + 'inset 0 -3px 0 #f5b14c';
      seqBox.append(e);
    });
    pairs.innerHTML = '';
    for (let k = 1; k <= T; k++) {
      const ctxT = seq.slice(i0, i0 + k).map(s => s.t).join(' ');
      const tgt = seq[i0 + k];
      pairs.append(h('div', { class: 'mono small' }, h('span', { class: 'muted' }, ctxT), '  →  ', h('b', { style: { color: tgt.eot ? '#ff7a9c' : '#f5b14c' } }, tgt.t)));
    }
  }
  upd();
};

/* ---------------------------------------------------------------- Token embedding */
W.embLookup = (root) => {
  const { h } = U;
  const vocab = ['el', 'gato', 'come', 'pescado', 'perro', 'la', 'casa', 'duerme', '.', 'y'];
  const D = 12, r = U.rng(7);
  const Wm = U.randMat(vocab.length, D, r, 0.9);
  const sent = ['el', 'gato', 'come', 'pescado', '.'].map(w => vocab.indexOf(w));
  let sel = 1, onehot = false;
  const tokBox = h('div');
  const ohBox = h('div', { style: { margin: '6px 0' } });
  const Wbox = U.matrix(Wm, { rowLabels: vocab.map((w, i) => `${i} · ${w}`), colLabels: [...Array(D).keys()].map(j => 'd' + j), color: v => U.divColor(v, 2), text: v => U.fmt(v, 1), cell: 36, onclick: (i) => { const p = sent.indexOf(i); if (p >= 0) { sel = p; upd(); } } });
  const outM = U.matrix(sent.map(i => Wm[i]), { rowLabels: sent.map((i, p) => `pos ${p} · ${vocab[i]}`), color: v => U.divColor(v, 2), text: v => U.fmt(v, 1), cell: 36 });
  const vec = U.vbars(Wm[sent[sel]], { range: 2.5, height: 70 });
  const desc = h('div', { class: 'note' });
  root.append(
    h('div', { class: 'ctl' }, h('span', { class: 'muted small' }, 'frase:'), tokBox, U.check('mostrar como one-hot × W', false, v => { onehot = v; upd(); })),
    h('div', { class: 'w-row' },
      U.card('W = tok_emb.weight  [vocab × dim]  (aquí 10 × 12, en GPT-2 50257 × 768)', ohBox, Wbox),
      h('div', { class: 'w-col w-grow' }, U.card('vector del token seleccionado', vec, desc), U.card('salida de tok_emb(ids)  [T × dim]', outM))));
  function upd() {
    tokBox.innerHTML = '';
    sent.forEach((id, p) => tokBox.append(tokChip({ t: vocab[id], id }, p, { class: 'tok click' + (p === sel ? ' sel' : ''), onclick: () => { sel = p; upd(); } })));
    const id = sent[sel];
    Wbox.clearHL(); Wbox.cells[id].forEach(c => c.classList.add('hl'));
    outM.clearHL(); outM.cells[sel].forEach(c => c.classList.add('hl'));
    vec.set(Wm[id], { range: 2.5 });
    ohBox.innerHTML = '';
    if (onehot) {
      ohBox.append(h('div', { class: 'small muted' }, `one-hot(${id}) =`), U.matrix([vocab.map((_, i) => i === id ? 1 : 0)], { color: v => v ? '#3ef0d0' : '#0d1a18', text: v => v, cell: 22 }),
        h('div', { class: 'small muted', style: { marginTop: '4px' } }, 'Multiplicar este vector por W suma 1 × (fila ' + id + ') + 0 × (todas las demás). El resultado es la fila ' + id + '.'));
    }
    desc.innerHTML = `ID <b>${id}</b> ("${vocab[id]}") → fila ${id} de W. No hay cálculo, solo se copia la fila. Haz click en una fila de W que esté en la frase para seleccionarla.`;
  }
  upd();
};

/* ---------------------------------------------------------------- Positional embedding */
W.posEmb = (root) => {
  const { h } = U;
  const words = ['el', 'perro', 'vio', 'el', 'gato'];
  const D = 16, P = 32;
  const tokV = w => U.randVec(D, U.rng(U.hashStr(w)), 1);
  const learned = U.randMat(P, D, U.rng(11), 0.6);
  const sinus = Array.from({ length: P }, (_, p) => Array.from({ length: D }, (_, i) => { const k = Math.floor(i / 2), f = p / Math.pow(100, 2 * k / D); return i % 2 ? Math.cos(f) : Math.sin(f); }));
  let kind = 'learned', A = 0, B = 3, next = 'B';
  const tokBox = h('div');
  const rows = {};
  ['tok', 'pos', 'sum'].forEach(k => rows[k] = [U.vbars(Array(D).fill(0), { height: 54 }), U.vbars(Array(D).fill(0), { height: 54 })]);
  const sims = h('div', { class: 'kv' });
  const heat = h('div');
  root.append(
    h('div', { class: 'ctl' }, h('span', { class: 'muted small' }, 'click para elegir A y B:'), tokBox, U.seg([['learned', 'aprendidas (GPT-2)'], ['sin', 'sinusoidales (2017)']], kind, v => { kind = v; upd(); })),
    h('div', { class: 'w-row' },
      h('div', { class: 'w-col w-grow' },
        h('div', { class: 'grid2' }, ['A', 'B'].map((lbl, j) => U.card(`posición ${lbl}`,
          h('div', { class: 'small muted' }, 'tok_emb'), rows.tok[j], h('div', { class: 'small muted' }, '+ pos_emb'), rows.pos[j], h('div', { class: 'small muted' }, '= entrada al bloque 1'), rows.sum[j]))),
        sims),
      U.card(`pos_emb: ${P} posiciones × ${D} dims`, heat)));
  function upd() {
    tokBox.innerHTML = '';
    words.forEach((w, p) => tokBox.append(h('span', { class: 'tok click' + (p === A || p === B ? ' sel' : ''), style: { background: p === A ? '#3ef0d033' : p === B ? '#f5b14c33' : '#0d1c1a' }, onclick: () => { if (next === 'A') { A = p; next = 'B'; } else { B = p; next = 'A'; } upd(); } }, h('span', null, w), h('span', { class: 'id' }, `pos ${p}${p === A ? ' · A' : p === B ? ' · B' : ''}`))));
    const PM = kind === 'learned' ? learned : sinus;
    const tA = tokV(words[A]), tB = tokV(words[B]);
    const sA = tA.map((v, i) => v + PM[A][i]), sB = tB.map((v, i) => v + PM[B][i]);
    [[tA, PM[A], sA], [tB, PM[B], sB]].forEach(([t, p, s], j) => { rows.tok[j].set(t, { range: 2.5 }); rows.pos[j].set(p, { range: 2.5, colors: ['#a78bfa'] }); rows.sum[j].set(s, { range: 3.5, colors: ['#3ef0d0'] }); });
    sims.innerHTML = '';
    sims.append(U.stat('cos(tok A, tok B)', U.fmt(U.cos(tA, tB), 3)), U.stat('cos(entrada A, entrada B)', U.fmt(U.cos(sA, sB), 3)));
    sims.append(h('div', { class: 'note', style: { flexBasis: '100%' }, html: words[A] === words[B] ? `Las dos posiciones tienen la palabra "<b>${words[A]}</b>". Su embedding de token es idéntico (coseno 1). Después de sumar la posición, el modelo ya puede distinguirlas.` : 'Elige dos posiciones con la misma palabra (0 y 3) para ver el efecto con claridad.' }));
    heat.innerHTML = '';
    const m = U.matrix(PM, { rowLabels: PM.map((_, i) => i), color: v => U.divColor(v, 1.2), text: () => '', cell: 13 });
    m.querySelectorAll('.c').forEach(c => { c.style.height = '9px'; });
    m.querySelectorAll('.rh').forEach(c => { c.style.fontSize = '8px'; c.style.height = '9px'; });
    m.cells[A].forEach(c => c.classList.add('hl')); m.cells[B].forEach(c => c.classList.add('hl2'));
    heat.append(m, h('p', { class: 'note', style: { maxWidth: '260px' } }, kind === 'learned' ? 'Aprendidas: valores aleatorios al inicio. El entrenamiento les da estructura.' : 'Sinusoidales: cada par de columnas oscila con otra frecuencia. Las primeras cambian rápido y las últimas lento.'));
  }
  upd();
};

/* ---------------------------------------------------------------- Dropout */
W.dropoutGrid = (root) => {
  const { h } = U;
  const R = 8, C = 16;
  let p = 0.5, train = true, ones = false, seed = 1;
  const base = U.randMat(R, C, U.rng(3)).map(r => r.map(v => 0.25 + Math.abs(v) * 0.5));
  const gridIn = U.matrix(base, { color: v => U.seqColor(v, 2.2, [245, 177, 76]), text: v => U.fmt(v, 1), cell: 30 });
  const gridOut = U.matrix(base, { color: v => U.seqColor(v, 2.2, [62, 240, 208]), text: v => U.fmt(v, 1), cell: 30 });
  const sts = { k: U.stat('sobreviven', ''), s: U.stat('escala', ''), mi: U.stat('media entrada', ''), mo: U.stat('media salida', '') };
  let anim = null;
  root.append(
    h('div', { class: 'ctl' }, U.slider({ label: 'p', min: 0, max: 0.9, step: 0.05, value: p, fmt: v => v.toFixed(2), oninput: v => { p = v; upd(); } }),
      U.seg([['train', 'model.train()'], ['eval', 'model.eval()']], 'train', v => { train = v === 'train'; upd(); }),
      U.button('nueva máscara', () => { seed++; upd(); }),
      U.check('animar', false, v => { if (v) anim = setInterval(() => { if (!root.isConnected) return clearInterval(anim); seed++; upd(); }, 650); else clearInterval(anim); }),
      U.check('usar unos (ejemplo del libro)', false, v => { ones = v; upd(); })),
    h('div', { class: 'w-row' }, U.card('entrada', gridIn), U.card('salida de Dropout', gridOut)),
    h('div', { class: 'kv', style: { marginTop: '12px' } }, Object.values(sts)));
  function upd() {
    const X = ones ? base.map(r => r.map(() => 1)) : base;
    const r = U.rng(seed * 977);
    const s = 1 / (1 - p);
    const Y = X.map(row => row.map(v => !train ? v : (r() < p ? 0 : v * s)));
    gridIn.set(X); gridOut.set(Y, { text: v => v === 0 ? '0' : U.fmt(v, 1), color: v => v === 0 ? '#050909' : U.seqColor(v, 2.2, [62, 240, 208]) });
    const kept = Y.flat().filter(v => v !== 0).length;
    sts.k.set(`${kept}/${R * C}`); sts.s.set(train ? '× ' + s.toFixed(2) : '× 1'); sts.mi.set(U.fmt(U.mean(X.flat()), 3)); sts.mo.set(U.fmt(U.mean(Y.flat()), 3));
  }
  upd();
};

/* ---------------------------------------------------------------- Bloque: corriente residual */
W.residualStream = (root) => {
  const { h } = U;
  const D = 48, Hd = 96;
  let n = 12, preLN = true, short = true, gain = 1.0;
  const ln = v => { const m = U.mean(v), s = Math.sqrt(U.variance(v) + 1e-5); return v.map(x => (x - m) / s); };
  const mk = (o, i, r) => U.randMat(o, i, r, 1 / Math.sqrt(i));
  const blocks = Array.from({ length: 24 }, (_, b) => { const r = U.rng(100 + b); return { A: mk(D, D, r), W1: mk(Hd, D, r), W2: mk(D, Hd, r) }; });
  const x0 = U.randVec(D, U.rng(5), 1);
  let res;
  const plot = U.canvas(h('div'), 220, draw);
  const strip = h('div', { style: { overflowX: 'auto' } });
  const sts = { r: U.stat('RMS final', ''), c: U.stat('cos(x final, x₀)', ''), g: U.stat('RMS entrada a subcapa', '') };
  root.append(
    h('div', { class: 'ctl' },
      U.slider({ label: 'bloques', min: 1, max: 24, value: n, oninput: v => { n = v; upd(); } }),
      U.slider({ label: 'escala de pesos', min: 0.5, max: 2.5, step: 0.05, value: gain, fmt: v => v.toFixed(2), oninput: v => { gain = v; upd(); } }),
      U.check('LayerNorm antes de cada subcapa', true, v => { preLN = v; upd(); }),
      U.check('shortcuts', true, v => { short = v; upd(); })),
    h('div', { class: 'w-row' },
      h('div', { class: 'w-col w-grow' }, U.card('a lo largo de las subcapas (atención, FF, atención, FF...)', plot.cv.parentNode,
        h('div', { class: 'legend' }, h('span', null, h('i', { style: { background: '#3ef0d0' } }), 'RMS de x (escala log, eje izq.)'), h('span', null, h('i', { style: { background: '#f5b14c' } }), 'cos(x, x₀) (eje der.)'))),
        h('div', { class: 'kv' }, Object.values(sts))),
      U.card('vector x después de cada subcapa (filas) · 48 dims', strip)),
    h('p', { class: 'note', html: 'Con un solo token la atención se reduce a una transformación lineal de V, que es lo que se simula aquí. Las correcciones son pequeñas a propósito, igual que en GPT-2, que inicializa las capas que escriben en la corriente residual con pesos divididos por √N. Con todo activado la información de la entrada se conserva y el tamaño crece despacio. Sin shortcuts, cada subcapa reemplaza a x y el parecido con la entrada desaparece. Sin LayerNorm y con pesos grandes, la magnitud se dispara.' }));
  function upd() {
    let x = x0.slice(); const xs = [x.slice()]; const inR = [];
    for (let b = 0; b < n; b++) {
      const B = blocks[b];
      for (const sub of ['att', 'ff']) {
        const inp = preLN ? ln(x) : x;
        inR.push(Math.sqrt(U.mean(inp.map(v => v * v))));
        let d;
        if (sub === 'att') d = U.matVec(B.A, inp).map(v => v * gain * 0.18);
        else d = U.matVec(B.W2, U.matVec(B.W1, inp).map(v => U.geluTanh(v * gain))).map(v => v * gain * 0.3);
        x = short ? x.map((v, i) => v + d[i]) : d;
        if (!x.every(Number.isFinite)) x = x.map(v => Number.isFinite(v) ? v : Math.sign(v) * 1e30);
        xs.push(x.slice());
      }
    }
    res = { xs, rms: xs.map(v => Math.sqrt(U.mean(v.map(a => a * a)))), cs: xs.map(v => U.cos(v, x0)) };
    sts.r.set(U.fmt(res.rms[res.rms.length - 1], 2)); sts.c.set(U.fmt(res.cs[res.cs.length - 1], 3)); sts.g.set('≈ ' + U.fmt(U.mean(inR), 2));
    plot.redraw();
    strip.innerHTML = '';
    const mx = Math.max(...xs.map(v => Math.max(...v.map(Math.abs))));
    const m = U.matrix(xs, { rowLabels: xs.map((_, i) => i === 0 ? 'x₀' : `${Math.ceil(i / 2)}${i % 2 ? 'a' : 'f'}`), color: v => U.divColor(v, mx * 0.6), text: () => '', cell: 5 });
    m.style.gap = '0'; m.querySelectorAll('.c').forEach(c => { c.style.height = '7px'; c.style.borderRadius = '0'; c.style.minWidth = '5px'; });
    m.querySelectorAll('.rh').forEach(c => { c.style.fontSize = '8px'; c.style.height = '7px'; });
    strip.append(m);
  }
  function draw(ctx, w, hh) {
    if (!res) return;
    const lr = res.rms.map(v => Math.log10(Math.max(v, 1e-6)));
    const y0 = Math.min(-0.5, Math.floor(Math.min(...lr))), y1 = Math.max(1, Math.ceil(Math.max(...lr)));
    const A = U.axes(ctx, w, hh, { x0: 0, x1: res.rms.length - 1, y0, y1, gridX: Math.max(2, Math.ceil(res.rms.length / 12)), gridY: 1, labelX: 'subcapa', labelY: 'log₁₀ RMS' });
    ctx.lineWidth = 2; ctx.strokeStyle = '#3ef0d0'; ctx.beginPath(); lr.forEach((v, i) => i ? ctx.lineTo(A.X(i), A.Y(v)) : ctx.moveTo(A.X(i), A.Y(v))); ctx.stroke();
    const Yc = c => A.Y(y0 + (c + 1) / 2 * (y1 - y0));
    ctx.strokeStyle = '#f5b14c'; ctx.beginPath(); res.cs.forEach((v, i) => i ? ctx.lineTo(A.X(i), Yc(v)) : ctx.moveTo(A.X(i), Yc(v))); ctx.stroke();
    ctx.fillStyle = '#f5b14c'; ctx.fillText('cos 1', w - 46, Yc(1) + 12); ctx.fillText('cos 0', w - 46, Yc(0) - 4);
  }
  upd();
};
