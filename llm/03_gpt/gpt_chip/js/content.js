/* Contenido de cada componente del GPT. Cada nodo tiene su texto, su código, su laboratorio
   y, si tiene subcomponentes, el layout del circuito en coordenadas de 160 × 100. */

function lnLayout(withPrePost, inLabel, outLabel) {
  const items = [
    { k: 'xin', kind: 'io', label: 'x', sub: inLabel, x: 2, y: 40, w: 14, h: 16 },
    { id: 'ln_stats', x: 24, y: 34, w: 28, h: 28 },
    { id: 'ln_norm', x: 60, y: 34, w: 30, h: 28 },
    { id: 'ln_eps', x: 63, y: 72, w: 24, h: 14 },
    { id: 'ln_affine', x: 98, y: 34, w: 28, h: 28 },
    { k: 'out', kind: 'io', label: 'y', sub: outLabel, x: 134, y: 40, w: 22, h: 16 },
  ];
  const links = [['xin', 'ln_stats'], ['ln_stats', 'ln_norm'], ['ln_eps', 'ln_norm', 'vu'], ['ln_norm', 'ln_affine'], ['ln_affine', 'out']];
  const annos = [{ x: 24, y: 66, t: 'una media y una varianza por token' }, { x: 98, y: 27, t: '768 + 768 parámetros', cls: 'gold' }];
  if (withPrePost) items.push({ id: 'ln_prepost', x: 100, y: 72, w: 34, h: 14 });
  return { items, links, annos };
}

const NODES = {

/* =====================================================================  NIVEL 0 */
gpt: {
  title: 'GPT-2 · 124M', short: 'GPT-2', part: 'GPT2-124M', hue: 'out',
  tagline: 'Recibe una secuencia de token IDs y devuelve, para cada posición, un puntaje por cada uno de los 50 257 tokens del vocabulario.',
  labHint: 'Calculadora de parámetros, memoria y formas de los tensores para cualquier configuración.',
  widget: 'paramCalc',
  labIntro: 'Mueve la configuración y mira cómo cambia el tamaño del modelo. Haz click en un segmento de la barra para ir a ese componente. Abajo puedes seguir la forma del tensor en cada etapa.',
  purpose: `<p>GPT significa <b>generative pretrained transformer</b>. Su único trabajo es predecir el siguiente token. Recibe hasta 1024 token IDs y para cada posición produce 50 257 números llamados <b>logits</b>. El logit más alto de la última posición señala el token que el modelo considera más probable.</p>
  <p>Para generar texto se repite ese paso muchas veces. Se toma el token elegido, se agrega al final de la entrada y se vuelve a llamar al modelo. Por eso se dice que el modelo es <b>autoregresivo</b>.</p>`,
  how: `<p>Los datos recorren el chip de izquierda a derecha.</p>
  <div class="formula">texto → <span class="c4">tokenizer</span> → IDs → <span class="c4">tok_emb + pos_emb</span> → dropout → <span class="c1">12 × bloque</span> → <span class="c2">final_norm</span> → <span class="c3">out_head</span> → logits</div>
  <p>Todo lo que pasa entre los embeddings y <code>out_head</code> conserva la forma <code>[batch, seq_len, 768]</code>. Esa decisión de diseño es la que permite apilar 12 bloques iguales (o 48, como en GPT-2 XL) sin cambiar nada más.</p>
  <div class="callout">Durante el entrenamiento se usan las predicciones de todas las posiciones al mismo tiempo, porque cada posición tiene su propio "siguiente token" en el texto. Al generar solo interesa la última fila de los logits.</div>`,
  shapes: [['token IDs', '[2, 4]'], ['tok_emb(ids)', '[2, 4, 768]'], ['pos_emb(arange(4))', '[4, 768]'], ['suma (broadcasting)', '[2, 4, 768]'], ['salida de cada bloque', '[2, 4, 768]'], ['final_norm', '[2, 4, 768]'], ['logits', '[2, 4, 50257]']],
  params: `<p>Sumando todo da <b>163 009 536</b> parámetros. El GPT-2 original comparte la matriz de <code>tok_emb</code> con <code>out_head</code> (<i>weight tying</i>), y así se llega a los famosos <b>124 412 160</b>. En float32 son 4 bytes por parámetro, unos 622 MB para la versión sin compartir.</p>`,
  code: `
GPT_CONFIG_124M = {
    "vocab_size": 50257, "context_length": 1024, "emb_dim": 768,
    "n_heads": 12, "n_layers": 12, "drop_rate": 0.1, "qkv_bias": False
}

class GPTModel(nn.Module):
    def __init__(self, cfg):
        super().__init__()
        self.tok_emb = nn.Embedding(cfg["vocab_size"], cfg["emb_dim"])
        self.pos_emb = nn.Embedding(cfg["context_length"], cfg["emb_dim"])
        self.drop_emb = nn.Dropout(cfg["drop_rate"])
        self.trf_blocks = nn.Sequential(
            *[TransformerBlock(cfg) for _ in range(cfg["n_layers"])])
        self.final_norm = LayerNorm(cfg["emb_dim"])
        self.out_head = nn.Linear(cfg["emb_dim"], cfg["vocab_size"], bias=False)

    def forward(self, in_idx):
        batch_size, seq_len = in_idx.shape
        tok_embeds = self.tok_emb(in_idx)
        pos_embeds = self.pos_emb(torch.arange(seq_len, device=in_idx.device))
        x = tok_embeds + pos_embeds
        x = self.drop_emb(x)
        x = self.trf_blocks(x)
        x = self.final_norm(x)
        logits = self.out_head(x)
        return logits`,
  keys: [
    'Todos los bloques reciben y devuelven <code>[batch, seq_len, 768]</code>, por eso se pueden apilar.',
    'Casi la mitad de los parámetros está en las feed forward (≈56.7 M) y casi otra cuarta parte en <code>tok_emb</code> (≈38.6 M).',
    'La atención es el único lugar donde los tokens intercambian información. Todo lo demás trabaja token por token.',
    'Sin entrenar, el modelo genera cosas como "Hello, I am Featureiman Byeswickattribute argue". Los pesos todavía son aleatorios.',
  ],
  layout: {
    items: [
      { k: 'txt', kind: 'io', label: '"Every effort moves you"', sub: 'texto de entrada', x: 4, y: 3, w: 40, h: 10 },
      { id: 'tokenizer', x: 4, y: 19, w: 40, h: 13 },
      { id: 'tok_emb', x: 4, y: 40, w: 19, h: 15 },
      { id: 'pos_emb', x: 25, y: 40, w: 19, h: 15 },
      { k: 'plus', kind: 'sum', x: 21, y: 61, w: 6, h: 6 },
      { k: 'drop', id: 'dropout', sub: 'drop_emb · p = 0.1', x: 4, y: 74, w: 40, h: 12 },
      { id: 'block', x: 58, y: 16, w: 44, h: 70, big: true, stack: true },
      { id: 'final_norm', x: 116, y: 6, w: 40, h: 13 },
      { id: 'out_head', x: 116, y: 28, w: 40, h: 13 },
      { id: 'softmax', x: 116, y: 52, w: 40, h: 12, sub: 'logits → probabilidades' },
      { k: 'next', kind: 'io', id: 'decoding', label: '"forward"', sub: 'siguiente token', x: 116, y: 76, w: 40, h: 11 },
    ],
    links: [
      ['txt', 'tokenizer', 'v'], ['tokenizer', 'tok_emb', 'v'], ['tokenizer', 'pos_emb', 'v'],
      { path: [[13.5, 55], [13.5, 64], [21, 64]] }, { path: [[34.5, 55], [34.5, 64], [27, 64]] },
      { path: [[24, 67], [24, 74]] },
      { path: [[44, 80], [51, 80], [51, 51], [58, 51]] },
      { path: [[102, 51], [109, 51], [109, 12.5], [116, 12.5]] },
      ['final_norm', 'out_head', 'v'], ['out_head', 'softmax', 'v'], ['softmax', 'next', 'v'],
    ],
    annos: [
      { x: 27, y: 34, t: 'IDs [b, T]' }, { x: 29, y: 69.5, t: '[b, T, 768]' }, { x: 104, y: 46, t: '[b,T,768]' },
      { x: 137, y: 44.5, t: '[b, T, 50257]' }, { x: 61, y: 88, t: 'la forma se conserva en los 12 bloques', cls: 'gold' },
    ],
  },
},

/* =====================================================================  TOKENIZER */
tokenizer: {
  title: 'Tokenizer BPE', short: 'Tokenizer', part: 'TIK-50257', hue: 'io', sub: 'texto → token IDs',
  tagline: 'Convierte el texto en enteros usando byte pair encoding. Vive fuera del <code>nn.Module</code> y no tiene pesos entrenables.',
  labHint: 'Escribe cualquier texto y mira cómo un BPE de juguete lo parte en tokens.',
  widget: 'tokenizerDemo',
  labIntro: 'Este tokenizer de juguete aprendió sus merges con un corpus corto en español. Escribe palabras que estén en el corpus y otras inventadas. Las conocidas quedan en pocos tokens y las nuevas se parten en pedazos. Arriba está el ejemplo real de GPT-2 que usa el libro.',
  purpose: `<p>Una red neuronal solo opera con números, así que el texto se convierte primero en una lista de IDs. GPT-2 usa <b>BPE</b> con un vocabulario de <b>50 257</b> tokens. Las palabras frecuentes son un solo token y las raras se parten en subpalabras, de modo que cualquier texto se puede representar y nunca aparece un token "desconocido".</p>`,
  how: `<p>El vocabulario empieza con los <b>256 bytes</b> posibles. Encima hay <b>50 000 merges</b> aprendidos, cada uno junta dos tokens en uno nuevo. Al final está el token especial <code>&lt;|endoftext|&gt;</code>.</p>
  <div class="formula">256 bytes + 50 000 merges + 1 especial = 50 257</div>
  <p>El espacio va pegado al token que sigue. Por eso <code>" effort"</code> (con espacio, id 3626) y <code>"effort"</code> sin espacio son tokens distintos. Con el ejemplo del libro:</p>
  <div class="formula">"Every effort moves you" → [6109, 3626, 6100, 345]</div>
  <p>El inglés queda muy bien comprimido porque el corpus de GPT-2 era casi todo en inglés. En español las palabras se parten más y un mismo texto gasta más tokens.</p>`,
  shapes: [['texto', 'str'], ['tokenizer.encode(texto)', 'list[int] de largo T'], ['torch.stack de 2 textos', '[2, T]']],
  code: `
import tiktoken
tokenizer = tiktoken.get_encoding("gpt2")

batch = []
txt1 = "Every effort moves you"
txt2 = "Every day holds a"
batch.append(torch.tensor(tokenizer.encode(txt1)))
batch.append(torch.tensor(tokenizer.encode(txt2)))
batch = torch.stack(batch, dim=0)
print(batch)
# tensor([[6109, 3626, 6100,  345],
#         [6109, 1110, 6622,  257]])`,
  keys: ['El tokenizer se entrena antes y aparte del modelo. Después queda fijo.', 'El tamaño del vocabulario define el tamaño de <code>tok_emb</code> y de <code>out_head</code>.', 'Más tokens por texto significa usar más contexto y más cómputo.'],
  related: ['tok_emb', 'decoding'],
  layout: {
    items: [
      { k: 'txt', kind: 'io', label: '"Every effort moves you"', sub: 'str', x: 3, y: 38, w: 28, h: 18 },
      { id: 'bpe', x: 42, y: 28, w: 38, h: 32, big: true },
      { id: 'special', x: 42, y: 72, w: 38, h: 14 },
      { k: 'ids', kind: 'io', label: '[6109, 3626, 6100, 345]', sub: 'token IDs · van a tok_emb', x: 94, y: 36, w: 58, h: 22 },
    ],
    links: [['txt', 'bpe'], ['bpe', 'ids'], ['special', 'ids']],
    annos: [{ x: 42, y: 21, t: '256 bytes + 50 000 merges', cls: 'gold' }, { x: 94, y: 62, t: 'enteros entre 0 y 50 256' }],
  },
},

bpe: {
  title: 'Byte Pair Encoding', short: 'BPE', part: 'BPE-MRG', hue: 'io', sub: 'merges aprendidos',
  tagline: 'Algoritmo que construye el vocabulario juntando una y otra vez el par de tokens vecinos más frecuente.',
  widget: 'bpeTrainer',
  labIntro: 'Entrena un BPE paso a paso. Cada click en <b>siguiente merge</b> busca el par de tokens vecinos más frecuente en el corpus, lo junta en un token nuevo y lo agrega al vocabulario. Puedes cambiar el corpus.',
  purpose: `<p>Tokenizar por palabras completas deja afuera cualquier palabra que no esté en el vocabulario. Tokenizar por caracteres produce secuencias larguísimas. BPE queda en el medio. Empieza con caracteres (o bytes) y va creando tokens para las combinaciones que más se repiten.</p>`,
  how: `<p><b>Entrenamiento</b></p>
  <ul><li>Partir cada palabra del corpus en caracteres.</li><li>Contar cuántas veces aparece cada par de tokens vecinos.</li><li>Juntar el par más frecuente en un token nuevo y guardar esa regla (merge).</li><li>Repetir hasta tener el tamaño de vocabulario deseado.</li></ul>
  <p><b>Tokenizar texto nuevo</b></p>
  <p>Se parte en caracteres y se aplican los merges en el mismo orden en que se aprendieron. Si una palabra nunca se vio, igual queda representada como una secuencia de pedazos más pequeños, en el peor caso bytes sueltos.</p>
  <div class="callout">GPT-2 trabaja sobre bytes UTF-8. Una letra con tilde ocupa dos bytes y puede terminar repartida en dos tokens si ese merge no se aprendió.</div>`,
  keys: ['El orden de los merges importa. Es parte del tokenizer igual que el vocabulario.', 'El símbolo ␣ representa el espacio que va pegado al inicio de la palabra (GPT-2 usa Ġ).', 'Cada merge agrega exactamente un token al vocabulario.'],
  related: ['tokenizer', 'special'],
},

special: {
  title: 'Tokens especiales', short: '<|endoftext|>', part: 'EOT-50256', hue: 'io', sub: 'id 50256',
  tagline: 'GPT-2 tiene un único token especial, <code>&lt;|endoftext|&gt;</code>, que marca dónde termina un documento.',
  widget: 'specialTokens',
  labIntro: 'Para entrenar se concatenan muchos documentos en una sola secuencia larga, separados por <code>&lt;|endoftext|&gt;</code>. Luego una ventana deslizante corta pares de entrada y objetivo, donde el objetivo es la entrada corrida un token. Mueve la ventana.',
  purpose: `<p>Cuando se juntan textos que no tienen relación, el modelo necesita una señal de que uno terminó y empieza otro. Ese es el papel de <code>&lt;|endoftext|&gt;</code> (id 50 256, el último del vocabulario).</p>
  <p>Otros tokenizers usan más tokens especiales como <code>[BOS]</code>, <code>[PAD]</code> o <code>[UNK]</code>. GPT-2 no los necesita. BPE nunca produce desconocidos, y cuando hace falta rellenar un batch se suele usar el mismo <code>&lt;|endoftext|&gt;</code> junto con una máscara en la loss.</p>`,
  how: `<p>Con <code>context_length = 1024</code> cada ejemplo de entrenamiento es un trozo de 1024 tokens y su objetivo es el mismo trozo corrido una posición.</p>
  <div class="formula">x = ids[i : i+T]     y = ids[i+1 : i+T+1]</div>
  <p>Así una sola ventana entrega T ejemplos de "dado esto, predice lo siguiente", uno por posición.</p>`,
  code: `
text = "Hello, do you like tea? <|endoftext|> In the sunlit terraces"
token_ids = tokenizer.encode(text, allowed_special={"<|endoftext|>"})
# el id 50256 aparece justo donde estaba <|endoftext|>

for i in range(0, len(token_ids) - max_length, stride):
    input_chunk = token_ids[i:i + max_length]
    target_chunk = token_ids[i + 1: i + max_length + 1]`,
  keys: ['El modelo aprende a predecir <code>&lt;|endoftext|&gt;</code> como cualquier otro token, y al generar puede usarse para detenerse.', 'El stride controla cuánto se solapan las ventanas.'],
  related: ['tokenizer', 'decoding'],
},

/* =====================================================================  EMBEDDINGS */
tok_emb: {
  title: 'Token embedding', short: 'tok_emb', part: 'EMB-50257×768', hue: 'embed', sub: '50257 × 768',
  tagline: 'Una tabla con una fila de 768 números por cada token del vocabulario. Convierte cada ID en su vector.',
  widget: 'embLookup',
  labIntro: 'Haz click en un token de la frase. La capa de embedding simplemente copia la fila de la tabla que corresponde a su ID. Activa la vista one-hot para ver que es lo mismo que multiplicar un vector one-hot por la matriz.',
  purpose: `<p>Los IDs son etiquetas arbitrarias. El 6109 no está "cerca" del 6110 en ningún sentido. La capa de embedding le asigna a cada token un vector de 768 números que sí puede expresar parecidos. Durante el entrenamiento, tokens que aparecen en contextos similares terminan con vectores cercanos.</p>`,
  how: `<p><code>nn.Embedding(50257, 768)</code> guarda una matriz <code>W</code> de 50 257 filas. Para el ID <i>i</i> devuelve <code>W[i]</code>. Es una búsqueda en tabla (lookup), muy barata.</p>
  <div class="formula">tok_emb(i) = W[i] = onehot(i) · W</div>
  <p>La igualdad con el producto one-hot explica por qué se puede entrenar como una capa lineal. El gradiente solo llega a las filas de los tokens que aparecieron en el batch.</p>
  <p>Al inicio los pesos son aleatorios (distribución normal). El significado aparece con el entrenamiento.</p>`,
  shapes: [['in_idx', '[b, T]'], ['W', '[50257, 768]'], ['tok_emb(in_idx)', '[b, T, 768]']],
  params: '<p>50 257 × 768 = <b>38 597 376</b> parámetros. Es casi un tercio del modelo de 124 M.</p>',
  code: `
self.tok_emb = nn.Embedding(cfg["vocab_size"], cfg["emb_dim"])
tok_embeds = self.tok_emb(in_idx)       # [batch, seq_len, 768]

# equivalente, mucho más lento:
onehot = torch.nn.functional.one_hot(in_idx, 50257).float()
tok_embeds = onehot @ self.tok_emb.weight`,
  keys: ['Es una tabla entrenable. Cada fila es el vector de un token.', 'El mismo token tiene siempre el mismo vector, esté donde esté. La posición la agrega <code>pos_emb</code>.', 'En el GPT-2 original esta matriz se reutiliza en <code>out_head</code> (weight tying).'],
  related: ['pos_emb', 'logits', 'tokenizer'],
},

pos_emb: {
  title: 'Positional embedding', short: 'pos_emb', part: 'EMB-1024×768', hue: 'embed', sub: '1024 × 768',
  tagline: 'Un vector aprendido por cada posición (0 a 1023) que se suma al vector del token para que el modelo sepa el orden.',
  widget: 'posEmb',
  labIntro: 'La frase tiene la palabra <b>el</b> dos veces. Su embedding de token es idéntico en las dos posiciones. Al sumar el embedding de posición los vectores finales quedan distintos. Haz click en las posiciones para compararlas y cambia entre posiciones aprendidas (GPT-2) y sinusoidales (transformer de 2017).',
  purpose: `<p>La atención, por sí sola, trata la entrada como un conjunto. Si se desordenan los tokens, cada uno recibe el mismo contexto en otro orden. Para que "el perro mordió al gato" y "el gato mordió al perro" sean distintos, cada posición aporta su propio vector.</p>`,
  how: `<p>GPT-2 usa <b>embeddings posicionales absolutos aprendidos</b>. Es otra <code>nn.Embedding</code>, esta vez con 1024 filas, y se consulta con <code>torch.arange(seq_len)</code>.</p>
  <div class="formula">x = tok_emb(ids) + pos_emb(arange(T))</div>
  <p>La suma usa broadcasting. <code>pos_embeds</code> tiene forma <code>[T, 768]</code> y se suma igual a cada ejemplo del batch. Se suma elemento a elemento para que la dimensión siga siendo 768.</p>
  <p>Estas 1024 filas son el origen del límite de contexto. El modelo no tiene vector para la posición 1024.</p>
  <div class="callout">El transformer de 2017 usaba senos y cosenos fijos. Modelos más nuevos como LLaMA usan RoPE, que rota los vectores Q y K según la posición dentro de la atención.</div>`,
  shapes: [['torch.arange(T)', '[T]'], ['pos_emb(...)', '[T, 768]'], ['tok_embeds + pos_embeds', '[b, T, 768]']],
  params: '<p>1024 × 768 = <b>786 432</b> parámetros.</p>',
  code: `
self.pos_emb = nn.Embedding(cfg["context_length"], cfg["emb_dim"])
pos_embeds = self.pos_emb(torch.arange(seq_len, device=in_idx.device))
x = tok_embeds + pos_embeds   # broadcasting sobre el batch`,
  keys: ['Mismo token en posiciones distintas da vectores de entrada distintos.', '<code>context_length</code> = número de filas de esta tabla.', 'Se entrena junto con el resto del modelo.'],
  related: ['tok_emb', 'mha'],
},

dropout: {
  title: 'Dropout', short: 'Dropout', part: 'DRP-0.1', hue: 'misc', sub: 'p = 0.1',
  tagline: 'Durante el entrenamiento apaga al azar una fracción <i>p</i> de los valores y escala el resto. En evaluación no hace nada.',
  widget: 'dropoutGrid',
  labIntro: 'Cada celda es una activación. En modo entrenamiento cada una se apaga con probabilidad <b>p</b> y las que sobreviven se multiplican por <b>1/(1−p)</b>. Mira que la media se mantiene parecida. Cambia a modo evaluación para ver que la capa deja pasar todo.',
  purpose: `<p>Es una técnica de regularización. Al apagar neuronas al azar en cada paso, la red no puede depender de unas pocas activaciones específicas y aprende representaciones más redundantes. Eso reduce el overfitting.</p>`,
  how: `<p>En cada llamada en modo <code>train()</code> se genera una máscara aleatoria nueva. Los valores apagados quedan en 0 y los demás se escalan.</p>
  <div class="formula">y = x · m / (1 − p),   m ~ Bernoulli(1 − p)</div>
  <p>El escalado mantiene el valor esperado de cada activación. Así, en <code>model.eval()</code>, cuando el dropout se desactiva, las magnitudes que ven las capas siguientes son las mismas que vieron al entrenar.</p>
  <p>En este GPT aparece en tres lugares. Después de los embeddings (<code>drop_emb</code>), sobre los pesos de atención y sobre la salida de la atención y de la feed forward antes del shortcut (<code>drop_shortcut</code>).</p>
  <div class="callout">En el entrenamiento de LLMs grandes con muchísimos datos es común usar p = 0, porque cada ejemplo se ve una o pocas veces y el overfitting preocupa menos.</div>`,
  shapes: [['entrada', 'cualquier forma'], ['salida', 'la misma forma']],
  params: '<p>No tiene parámetros.</p>',
  code: `
torch.manual_seed(123)
dropout = torch.nn.Dropout(0.5)
example = torch.ones(6, 6)
print(dropout(example))
# los valores que sobreviven valen 2.0 = 1 / (1 - 0.5), el resto 0

model.eval()    # desactiva el dropout para generar texto`,
  keys: ['Solo actúa en modo entrenamiento.', 'Escala por 1/(1−p) para conservar el valor esperado.', 'Cada forward usa una máscara distinta.'],
  related: ['attn_dropout', 'block'],
},

/* =====================================================================  BLOQUE */
block: {
  title: 'Transformer block', short: 'Transformer ×12', part: 'TRF-BLK', hue: 'attn', sub: 'atención + feed forward',
  tagline: 'La unidad que se repite 12 veces. Primero los tokens intercambian información y luego cada token procesa la suya, con normalización previa y shortcut en las dos partes.',
  labHint: 'Simula la corriente residual a lo largo de los 12 bloques y apaga la LayerNorm o los shortcuts.',
  widget: 'residualStream',
  labIntro: 'Cada bloque le suma dos correcciones al vector de cada token, una de la atención y otra de la feed forward. A esa <b>x</b> que viaja de bloque en bloque se le llama <b>corriente residual</b>. Aquí las subcapas tienen pesos aleatorios. Apaga la LayerNorm o los shortcuts y mira qué pasa con el tamaño del vector y con cuánto se parece a la entrada.',
  purpose: `<p>Cada bloque refina la representación de cada token. La <b>atención</b> trae información de los tokens anteriores y la <b>feed forward</b> transforma el vector resultante, token por token. Doce bloques seguidos permiten construir representaciones cada vez más abstractas.</p>`,
  how: `<p>GPT-2 usa la variante <b>Pre-LayerNorm</b>. La normalización se aplica a la copia que entra a cada subcapa y la suma usa la <code>x</code> original.</p>
  <div class="formula">x = x + Dropout(<span class="c1">MHA</span>(<span class="c2">LN₁</span>(x)))<br>x = x + Dropout(<span class="c3">FF</span>(<span class="c2">LN₂</span>(x)))</div>
  <p>Una forma útil de leerlo es pensar en <code>x</code> como un canal principal que atraviesa todo el modelo. Cada subcapa lee una versión normalizada del canal y escribe una corrección que se suma. Nada se reemplaza, todo se acumula.</p>
  <p>Entrada y salida tienen la misma forma, por eso el bloque se puede apilar y por eso funcionan los shortcuts.</p>`,
  shapes: [['entrada x', '[b, T, 768]'], ['LN₁(x)', '[b, T, 768]'], ['MHA(...)', '[b, T, 768]'], ['FF(LN₂(x))', '[b, T, 768]'], ['salida', '[b, T, 768]']],
  params: `<table class="shapes"><tr><td>Atención (W_q, W_k, W_v, out_proj)</td><td>2 360 064</td></tr><tr><td>Feed forward</td><td>4 722 432</td></tr><tr><td>2 × LayerNorm</td><td>3 072</td></tr><tr><td><b>Total por bloque</b></td><td><b>7 085 568</b></td></tr><tr><td>× 12 bloques</td><td>85 026 816</td></tr></table>`,
  code: `
class TransformerBlock(nn.Module):
    def __init__(self, cfg):
        super().__init__()
        self.att = MultiHeadAttention(
            d_in=cfg["emb_dim"], d_out=cfg["emb_dim"],
            context_length=cfg["context_length"], num_heads=cfg["n_heads"],
            dropout=cfg["drop_rate"], qkv_bias=cfg["qkv_bias"])
        self.ff = FeedForward(cfg)
        self.norm1 = LayerNorm(cfg["emb_dim"])
        self.norm2 = LayerNorm(cfg["emb_dim"])
        self.drop_shortcut = nn.Dropout(cfg["drop_rate"])

    def forward(self, x):
        shortcut = x
        x = self.norm1(x)
        x = self.att(x)
        x = self.drop_shortcut(x)
        x = x + shortcut
        shortcut = x
        x = self.norm2(x)
        x = self.ff(x)
        x = self.drop_shortcut(x)
        x = x + shortcut
        return x`,
  keys: ['Atención mezcla información entre tokens. Feed forward procesa cada token por separado.', 'Los 12 bloques tienen la misma estructura y pesos distintos.', 'Pre-LN (GPT-2) normaliza antes de cada subcapa. El transformer de 2017 normalizaba después de la suma.'],
  related: ['shortcut', 'layernorm', 'final_norm'],
  layout: {
    items: [
      { k: 'xin', kind: 'io', label: 'x', sub: '[b,T,768]', x: 2, y: 22, w: 12, h: 14 },
      { k: 'ln1', id: 'layernorm', label: 'LayerNorm 1', x: 20, y: 22, w: 22, h: 14 },
      { id: 'mha', x: 48, y: 19, w: 32, h: 20, big: true },
      { k: 'd1', id: 'dropout', sub: 'drop_shortcut', x: 86, y: 22, w: 18, h: 14 },
      { k: 'p1', id: 'shortcut', kind: 'sum', x: 111, y: 26, w: 6, h: 6 },
      { k: 'ln2', id: 'layernorm', label: 'LayerNorm 2', x: 20, y: 64, w: 22, h: 14 },
      { id: 'ff', x: 48, y: 61, w: 32, h: 20, big: true },
      { k: 'd2', id: 'dropout', sub: 'drop_shortcut', x: 86, y: 64, w: 18, h: 14 },
      { k: 'p2', id: 'shortcut', kind: 'sum', x: 111, y: 68, w: 6, h: 6 },
      { k: 'xout', kind: 'io', label: 'x', sub: 'al siguiente bloque', x: 128, y: 64, w: 28, h: 14 },
    ],
    links: [
      ['xin', 'ln1'], ['ln1', 'mha'], ['mha', 'd1'], ['d1', 'p1'],
      { path: [[16, 29], [16, 9], [114, 9], [114, 26]], cls: 'short' },
      { path: [[114, 32], [114, 50], [16, 50], [16, 71], [20, 71]] },
      { path: [[16, 71], [16, 92], [114, 92], [114, 74]], cls: 'short' },
      ['ln2', 'ff'], ['ff', 'd2'], ['d2', 'p2'], ['p2', 'xout'],
    ],
    annos: [
      { x: 52, y: 5.5, t: 'shortcut · x original', cls: 'res' }, { x: 52, y: 93.5, t: 'shortcut · x original', cls: 'res' },
      { x: 48, y: 41, t: '① mezcla información entre tokens' }, { x: 48, y: 83, t: '② procesa cada token por separado' },
      { x: 120, y: 34, t: 'x + Δ' }, { x: 120, y: 76, t: 'x + Δ' },
    ],
  },
},

/* =====================================================================  LAYER NORM */
layernorm: {
  title: 'Layer normalization', short: 'LayerNorm', part: 'LN-768', hue: 'norm', sub: 'media 0 · varianza 1',
  tagline: 'Normaliza el vector de cada token para que tenga media 0 y varianza 1, y luego le aplica una escala y un desplazamiento aprendidos.',
  labHint: 'Mueve los valores de un vector y mira cómo queda después de normalizar.',
  widget: 'layerNormLab',
  labIntro: 'Los valores por defecto son la primera fila del ejemplo del libro. Mueve los sliders y mira que la salida siempre queda con media 0 y varianza 1. Prueba el botón <b>× 10</b>, la salida no cambia. Luego juega con γ y β.',
  purpose: `<p>Mantiene los números en un rango estable a medida que atraviesan muchas capas. Sin ella, las activaciones pueden crecer o encogerse bloque tras bloque y los gradientes se vuelven inestables (exploding o vanishing). Con ella el entrenamiento converge más rápido y de forma más confiable.</p>`,
  how: `<p>Para cada token, por separado, se calculan la media y la varianza de sus 768 valores. Luego se resta la media, se divide por la desviación estándar y se aplican dos vectores entrenables.</p>
  <div class="formula">y = <span class="c2">γ</span> ⊙ (x − μ) / √(σ² + ε) + <span class="c2">β</span></div>
  <p>Es fácil confundirla con el softmax de la atención. El softmax convierte scores en pesos positivos que suman 1. La layer norm centra y escala un vector de características y tiene pesos entrenables.</p>
  <p>En este GPT hay 25. Dos por bloque (antes de la atención y antes de la feed forward) y <code>final_norm</code> al salir del último bloque.</p>`,
  shapes: [['x', '[b, T, 768]'], ['mean, var (dim=-1, keepdim)', '[b, T, 1]'], ['scale, shift', '[768]'], ['salida', '[b, T, 768]']],
  params: '<p><code>scale</code> (γ) y <code>shift</code> (β), 768 cada uno. <b>1 536</b> por LayerNorm, 38 400 en las 25.</p>',
  code: `
class LayerNorm(nn.Module):
    def __init__(self, emb_dim):
        super().__init__()
        self.eps = 1e-5
        self.scale = nn.Parameter(torch.ones(emb_dim))
        self.shift = nn.Parameter(torch.zeros(emb_dim))

    def forward(self, x):
        mean = x.mean(dim=-1, keepdim=True)
        var = x.var(dim=-1, keepdim=True, unbiased=False)
        norm_x = (x - mean) / torch.sqrt(var + self.eps)
        return self.scale * norm_x + self.shift`,
  keys: ['Normaliza cada token con sus propios valores. Los demás tokens y el batch no influyen.', 'La salida no cambia si la entrada se multiplica por una constante.', 'γ empieza en 1 y β en 0, así que al inicio la capa solo normaliza.'],
  related: ['final_norm', 'softmax', 'shortcut'],
  layout: lnLayout(true, '768 valores', 'normalizado'),
},

ln_stats: {
  title: 'Media y varianza', short: 'μ y σ²', part: 'LN-STAT', hue: 'norm', sub: 'mean, var · dim=-1',
  tagline: 'Las dos estadísticas que se calculan sobre los 768 valores de cada token.',
  widget: 'lnStats',
  labIntro: 'La media es el centro del vector y la varianza es el promedio de las distancias al cuadrado a ese centro. Mueve los valores. Cambia entre <b>unbiased=False</b> (lo que usa LayerNorm, divide por n) y <b>unbiased=True</b> (el valor por defecto de <code>torch.var</code>, divide por n−1).',
  purpose: `<p>Para normalizar hay que saber dónde está centrado el vector y qué tan dispersos están sus valores. Se calculan con <code>dim=-1</code>, es decir sobre la última dimensión, una vez por token.</p>`,
  how: `<div class="formula">μ = (1/n) Σ xᵢ<br>σ² = (1/n) Σ (xᵢ − μ)²</div>
  <p><code>keepdim=True</code> deja la forma <code>[b, T, 1]</code> en vez de <code>[b, T]</code>. Así la resta <code>x − mean</code> funciona por broadcasting sin tener que reorganizar ejes.</p>
  <p>LayerNorm usa <code>unbiased=False</code> (divide por n). Con n = 768 la diferencia contra n − 1 es mínima, pero la implementación original de GPT-2 en TensorFlow divide por n y el libro lo replica para poder cargar los pesos oficiales.</p>`,
  code: `
mean = x.mean(dim=-1, keepdim=True)                 # [b, T, 1]
var  = x.var(dim=-1, keepdim=True, unbiased=False)  # [b, T, 1]`,
  keys: ['dim=-1 significa "por token". Con dim=0 se normalizaría cada característica a través del batch, como en BatchNorm.', 'keepdim facilita el broadcasting.'],
  related: ['ln_norm', 'layernorm'],
},

ln_norm: {
  title: 'Normalizar', short: '(x − μ) / σ', part: 'LN-STD', hue: 'norm', sub: 'centrar y escalar',
  tagline: 'Resta la media y divide por la desviación estándar. El vector queda con media 0 y varianza 1.',
  widget: 'lnNormalize',
  labIntro: 'Cada punto es uno de los valores del vector de un token. Mira las dos fases. Primero se desplazan para que el centro quede en 0, luego se comprimen o estiran para que la dispersión sea 1. Abajo puedes comparar qué se normaliza con <b>dim=-1</b> (LayerNorm) y con <b>dim=0</b> (estilo BatchNorm).',
  purpose: `<p>Después de este paso todos los tokens llegan a la subcapa siguiente con valores en una escala comparable, sin importar cuánto haya crecido la corriente residual.</p>`,
  how: `<div class="formula">x̂ᵢ = (xᵢ − μ) / √(σ² + ε)</div>
  <p>La forma relativa del vector se conserva. Un valor que era el más alto sigue siéndolo. Lo que se pierde es la información de la escala absoluta y del promedio, que la capa puede recuperar con γ y β si le sirve.</p>
  <p>LayerNorm no depende del batch. Funciona igual con un solo ejemplo, con secuencias de cualquier largo y en entrenamiento o inferencia. Por eso se prefiere sobre BatchNorm en transformers.</p>`,
  code: `norm_x = (x - mean) / torch.sqrt(var + self.eps)`,
  keys: ['Se conserva el orden y la forma del vector.', 'Multiplicar la entrada por 10 da exactamente la misma salida.'],
  related: ['ln_eps', 'ln_affine'],
},

ln_eps: {
  title: 'Épsilon', short: 'ε = 1e-5', part: 'LN-EPS', hue: 'norm', sub: 'evita dividir por 0',
  tagline: 'Una constante muy pequeña que se suma a la varianza antes de sacar la raíz.',
  widget: 'lnEps',
  labIntro: 'Cuando todos los valores de un vector son casi iguales la varianza es casi 0, y dividir por su raíz dispara los números. Reduce la dispersión del vector y mira cómo ε pone un tope.',
  purpose: `<p>Protege la división. Si un token llega con todos sus valores iguales, σ² = 0 y sin ε el resultado sería una división 0/0 (NaN), que contamina todo el entrenamiento.</p>`,
  how: `<div class="formula">√(σ² + ε)  ≥  √ε ≈ 0.00316</div>
  <p>Con ε = 1e-5 el divisor nunca baja de 0.00316. En vectores normales, con varianzas cercanas a 1, ε prácticamente no cambia nada.</p>`,
  code: `self.eps = 1e-5
norm_x = (x - mean) / torch.sqrt(var + self.eps)`,
  keys: ['No es entrenable.', 'Solo importa cuando la varianza es comparable con ε o menor.'],
  related: ['ln_norm'],
},

ln_affine: {
  title: 'Scale y shift', short: 'γ · x̂ + β', part: 'LN-AFF', hue: 'norm', sub: 'parámetros entrenables',
  tagline: 'Dos vectores de 768 que el modelo aprende. Reescalan y desplazan cada dimensión después de normalizar.',
  widget: 'lnAffine',
  labIntro: 'El vector normalizado está fijo. Mueve γ y β de cada dimensión. El botón <b>deshacer la normalización</b> pone γ = σ y β = μ y recupera exactamente la entrada original. El modelo tiene esa libertad si le conviene.',
  purpose: `<p>Forzar media 0 y varianza 1 en todas las dimensiones podría quitarle al modelo información útil. γ (<code>scale</code>) y β (<code>shift</code>) le devuelven la capacidad de elegir la escala y el centro de cada dimensión.</p>`,
  how: `<div class="formula">yⱼ = γⱼ · x̂ⱼ + βⱼ</div>
  <p>γ se inicializa en unos y β en ceros, de modo que al principio la capa es una normalización pura. El entrenamiento ajusta cada dimensión por separado.</p>`,
  params: '<p>768 + 768 = 1 536 por LayerNorm.</p>',
  code: `self.scale = nn.Parameter(torch.ones(emb_dim))
self.shift = nn.Parameter(torch.zeros(emb_dim))
return self.scale * norm_x + self.shift`,
  keys: ['Son parámetros como cualquier peso y se actualizan con <code>loss.backward()</code>.', 'Cada una de las 25 LayerNorms tiene sus propios γ y β.'],
  related: ['ln_norm', 'layernorm'],
},

ln_prepost: {
  title: 'Pre-LN vs Post-LN', short: 'Pre-LN vs Post-LN', part: 'LN-POS', hue: 'norm', sub: 'dónde va la norma',
  tagline: 'GPT-2 normaliza antes de cada subcapa (Pre-LN). El transformer de 2017 normalizaba después de la suma (Post-LN).',
  widget: 'prePost',
  labIntro: 'Cambia entre las dos variantes y compara el diagrama y el camino del shortcut. La gráfica calcula con backpropagation el gradiente que llega a la entrada de cada bloque.',
  purpose: `<p>La posición de la LayerNorm cambia mucho la estabilidad del entrenamiento en modelos profundos.</p>`,
  how: `<div class="formula">Post-LN:  x = LN(x + F(x))<br>Pre-LN:   x = x + F(LN(x))</div>
  <p>En <b>Post-LN</b> el shortcut pasa por la normalización en cada bloque, así que el camino directo entre la salida y las primeras capas atraviesa muchas LayerNorms. Entrenar requiere un warmup cuidadoso del learning rate.</p>
  <p>En <b>Pre-LN</b> el shortcut queda limpio de principio a fin. El gradiente llega a todas las capas con magnitudes parecidas y el entrenamiento es más estable. A cambio la corriente residual crece sin normalizarse, y por eso hace falta <code>final_norm</code> al final.</p>`,
  keys: ['GPT-2, GPT-3 y la mayoría de LLMs modernos usan Pre-LN.', 'La final_norm existe por usar Pre-LN.'],
  related: ['final_norm', 'shortcut'],
},

final_norm: {
  title: 'Final LayerNorm', short: 'final_norm', part: 'LN-FINAL', hue: 'norm', sub: 'LayerNorm(768)',
  tagline: 'Una última LayerNorm aplicada a la salida del bloque 12, justo antes de proyectar al vocabulario.',
  labHint: 'Mismo laboratorio de LayerNorm, aplicado a un vector que creció a lo largo de 12 bloques.',
  widget: 'layerNormLab', widgetOpts: { grown: true },
  labIntro: 'Este vector simula la corriente residual después de 12 bloques, con valores grandes y desbalanceados. La final_norm lo devuelve a una escala estándar antes de <code>out_head</code>.',
  purpose: `<p>Con Pre-LN, cada bloque suma sus correcciones a <code>x</code> sin normalizar el resultado. Después de 24 sumas la corriente residual puede tener una escala grande y variable. La <code>final_norm</code> la estandariza para que los logits tengan una escala razonable.</p>`,
  how: `<p>Es la misma clase <code>LayerNorm</code>, con sus propios γ y β. El paper de GPT-2 la describe como "an additional layer normalization was added after the final self-attention block".</p>
  <div class="formula">logits = out_head(<span class="c2">final_norm</span>(x₁₂))</div>`,
  shapes: [['salida del bloque 12', '[b, T, 768]'], ['final_norm(x)', '[b, T, 768]']],
  params: '<p>1 536 parámetros.</p>',
  code: `
self.final_norm = LayerNorm(cfg["emb_dim"])
x = self.trf_blocks(x)
x = self.final_norm(x)
logits = self.out_head(x)`,
  keys: ['Es la única LayerNorm fuera de los bloques.', 'En el modelo Dummy del libro era <code>DummyLayerNorm</code>, que devolvía x sin cambios.'],
  related: ['layernorm', 'ln_prepost', 'out_head'],
  layout: lnLayout(false, 'salida bloque 12', 'a out_head'),
},

/* =====================================================================  ATENCIÓN */
mha: {
  title: 'Masked multi-head attention', short: 'Masked MHA', part: 'MHA-12×64', hue: 'attn', sub: '12 cabezas · causal',
  tagline: 'El único lugar donde los tokens se comunican. Cada token decide cuánto mirar a cada token anterior y arma un promedio ponderado de su información.',
  labHint: 'Mapa de atención de 12 cabezas sobre tu propia frase.',
  widget: 'attentionHeatmap',
  labIntro: 'Escribe una frase corta. Cada fila del mapa es un token preguntando y cada columna un token que responde. Los pesos de cada fila suman 1. Los pesos son aleatorios porque el modelo no está entrenado, pero cada cabeza ya muestra un patrón distinto. Desactiva la máscara para ver qué tokens del futuro quedarían visibles.',
  purpose: `<p>Para entender "it" en "the animal didn't cross the street because it was tired", el modelo necesita mirar "animal". La atención le permite a cada token traer información de cualquier token anterior, con pesos que dependen del contenido.</p>
  <p>Es <b>masked</b> (causal) porque un token solo puede mirar hacia atrás, nunca al futuro. Es <b>multi-head</b> porque hace 12 atenciones en paralelo, cada una en su propio subespacio de 64 dimensiones, y puede especializarse en un tipo de relación distinta.</p>`,
  how: `<div class="formula">Attention(Q, K, V) = softmax( (Q Kᵀ) / √d<sub>k</sub> + M ) · V</div>
  <ul><li>Proyectar x en <b>Q</b>, <b>K</b> y <b>V</b> con tres capas lineales.</li><li>Partir cada una en 12 cabezas de 64.</li><li>Comparar cada query con cada key (producto punto).</li><li>Dividir por √64 = 8.</li><li>Poner −∞ donde la key está en el futuro.</li><li>Softmax por fila.</li><li>Dropout sobre los pesos.</li><li>Promedio ponderado de los values.</li><li>Juntar las 12 cabezas y mezclarlas con <code>out_proj</code>.</li></ul>
  <p>La matriz de scores tiene T × T entradas por cabeza. Por eso el costo de la atención crece con el cuadrado del largo del contexto.</p>`,
  shapes: [['x', '[b, T, 768]'], ['Q, K, V', '[b, T, 768]'], ['en cabezas', '[b, 12, T, 64]'], ['scores = Q Kᵀ', '[b, 12, T, T]'], ['pesos · V', '[b, 12, T, 64]'], ['concat + out_proj', '[b, T, 768]']],
  params: '<p>3 × 768 × 768 (W_q, W_k, W_v sin bias) + 768 × 768 + 768 (out_proj) = <b>2 360 064</b> por bloque.</p>',
  code: `
class MultiHeadAttention(nn.Module):
    def __init__(self, d_in, d_out, context_length, dropout, num_heads, qkv_bias=False):
        super().__init__()
        assert d_out % num_heads == 0
        self.d_out = d_out
        self.num_heads = num_heads
        self.head_dim = d_out // num_heads
        self.W_query = nn.Linear(d_in, d_out, bias=qkv_bias)
        self.W_key = nn.Linear(d_in, d_out, bias=qkv_bias)
        self.W_value = nn.Linear(d_in, d_out, bias=qkv_bias)
        self.out_proj = nn.Linear(d_out, d_out)
        self.dropout = nn.Dropout(dropout)
        self.register_buffer("mask",
            torch.triu(torch.ones(context_length, context_length), diagonal=1))

    def forward(self, x):
        b, num_tokens, d_in = x.shape
        keys = self.W_key(x)
        queries = self.W_query(x)
        values = self.W_value(x)

        keys = keys.view(b, num_tokens, self.num_heads, self.head_dim).transpose(1, 2)
        queries = queries.view(b, num_tokens, self.num_heads, self.head_dim).transpose(1, 2)
        values = values.view(b, num_tokens, self.num_heads, self.head_dim).transpose(1, 2)

        attn_scores = queries @ keys.transpose(2, 3)
        mask_bool = self.mask.bool()[:num_tokens, :num_tokens]
        attn_scores.masked_fill_(mask_bool, -torch.inf)

        attn_weights = torch.softmax(attn_scores / keys.shape[-1]**0.5, dim=-1)
        attn_weights = self.dropout(attn_weights)

        context_vec = (attn_weights @ values).transpose(1, 2)
        context_vec = context_vec.contiguous().view(b, num_tokens, self.d_out)
        return self.out_proj(context_vec)`,
  keys: ['Cada fila de pesos suma 1, así que el resultado es un promedio ponderado de values.', 'Con la máscara, el token t solo usa información de las posiciones 0..t.', 'Usar 12 cabezas cuesta lo mismo que una sola cabeza de 768.', 'Memoria y cómputo crecen como T².'],
  related: ['ff', 'block', 'pos_emb'],
  layout: {
    items: [
      { k: 'xin', kind: 'io', label: 'x', sub: 'LN₁(x)', x: 2, y: 43, w: 12, h: 14 },
      { k: 'wq', id: 'qkv', label: 'W_query', sub: '768 → 768 · Q', part: 'LIN-Q', x: 20, y: 10, w: 18, h: 14 },
      { k: 'wk', id: 'qkv', label: 'W_key', sub: '768 → 768 · K', part: 'LIN-K', x: 20, y: 43, w: 18, h: 14 },
      { k: 'wv', id: 'qkv', label: 'W_value', sub: '768 → 768 · V', part: 'LIN-V', x: 20, y: 76, w: 18, h: 14 },
      { id: 'heads', x: 44, y: 36, w: 18, h: 28 },
      { id: 'scores', x: 68, y: 10, w: 17, h: 14 },
      { id: 'scale', x: 90, y: 10, w: 17, h: 14 },
      { id: 'mask', x: 112, y: 10, w: 17, h: 14 },
      { id: 'softmax', x: 134, y: 10, w: 21, h: 14, sub: 'por fila' },
      { id: 'attn_dropout', x: 134, y: 40, w: 21, h: 14 },
      { id: 'context', x: 134, y: 70, w: 21, h: 14 },
      { k: 'cat', id: 'concat_proj', label: 'Concatenar', sub: '12 × 64 → 768', part: 'CAT-12', x: 104, y: 71, w: 21, h: 12 },
      { k: 'op', id: 'concat_proj', label: 'out_proj', sub: '768 → 768', part: 'LIN-O', x: 77, y: 71, w: 21, h: 12 },
      { k: 'out', kind: 'io', label: 'salida', sub: '[b,T,768]', x: 50, y: 71, w: 20, h: 12 },
    ],
    links: [
      ['xin', 'wq'], ['xin', 'wk'], ['xin', 'wv'], ['wq', 'heads'], ['wk', 'heads'], ['wv', 'heads'],
      { path: [[62, 44], [65, 44], [65, 17], [68, 17]] },
      ['scores', 'scale'], ['scale', 'mask'], ['mask', 'softmax'],
      ['softmax', 'attn_dropout', 'v'], ['attn_dropout', 'context', 'v'],
      { path: [[62, 58], [129.5, 58], [129.5, 77], [134, 77]] },
      ['context', 'cat', 'hl'], ['cat', 'op', 'hl'], ['op', 'out', 'hl'],
    ],
    annos: [
      { x: 66, y: 27, t: '× 12 cabezas en paralelo', cls: 'gold' }, { x: 66, y: 36, t: 'Q · Kᵀ → [T × T]' },
      { x: 96, y: 54.5, t: 'V' }, { x: 66, y: 46, t: 'Q, K' }, { x: 134, y: 28, t: 'pesos [T × T]' },
    ],
  },
},

qkv: {
  title: 'Proyecciones Q, K, V', short: 'W_q · W_k · W_v', part: 'LIN-QKV', hue: 'attn', sub: '3 × Linear(768, 768)',
  tagline: 'Tres capas lineales que convierten cada vector de entrada en una query, una key y un value.',
  widget: 'qkvMatmul',
  labIntro: 'Son los 6 vectores de entrada de 3 dimensiones del capítulo 3 ("Your journey starts with one step"). Elige Q, K o V y pasa el mouse sobre una celda del resultado para ver el cálculo de ese número. Las matrices de pesos son aleatorias.',
  purpose: `<p>Si se compararan directamente los embeddings, cada token se parecería sobre todo a sí mismo y la relación sería simétrica. Con proyecciones aprendidas cada token tiene tres papeles distintos.</p>
  <ul><li><b>Query</b>: lo que este token está buscando.</li><li><b>Key</b>: la etiqueta con la que este token puede ser encontrado.</li><li><b>Value</b>: la información que este token entrega si lo eligen.</li></ul>
  <p>Funciona como una búsqueda difusa en un diccionario. La query se compara con todas las keys y se recupera una mezcla de los values.</p>`,
  how: `<div class="formula">Q = X W<sub>q</sub>     K = X W<sub>k</sub>     V = X W<sub>v</sub></div>
  <p>Se usa <code>nn.Linear</code> con <code>bias=False</code> (por <code>qkv_bias</code>). Es lo mismo que multiplicar por una matriz, y <code>nn.Linear</code> trae una inicialización mejor que <code>torch.rand</code>.</p>
  <p>El GPT-2 original hace las tres proyecciones con una sola capa <code>c_attn</code> de 768 → 2304 y luego parte el resultado en tres. El resultado es equivalente.</p>`,
  shapes: [['x', '[b, T, 768]'], ['W_q, W_k, W_v', '[768, 768] cada una'], ['Q, K, V', '[b, T, 768]']],
  params: '<p>768 × 768 = 589 824 cada una, 1 769 472 las tres.</p>',
  code: `
self.W_query = nn.Linear(d_in, d_out, bias=qkv_bias)
self.W_key   = nn.Linear(d_in, d_out, bias=qkv_bias)
self.W_value = nn.Linear(d_in, d_out, bias=qkv_bias)

queries = self.W_query(x)
keys    = self.W_key(x)
values  = self.W_value(x)`,
  keys: ['Cada fila del resultado depende solo del token de esa fila.', 'Q y K se usan para decidir a quién mirar. V es lo que se mezcla.'],
  related: ['scores', 'context', 'lin_up'],
},

heads: {
  title: 'Dividir en cabezas', short: 'view + transpose', part: 'SPLIT-12', hue: 'attn', sub: '768 → 12 × 64',
  tagline: 'Reorganiza Q, K y V para que cada una de las 12 cabezas trabaje con su propio trozo de 64 dimensiones.',
  widget: 'headSplit',
  labIntro: 'Cambia el número de cabezas. El vector de 768 se reparte en trozos iguales y cada color es una cabeza. Mira cómo cambian las formas en cada paso de <code>view</code> y <code>transpose</code>, y que el número de parámetros queda igual.',
  purpose: `<p>Una sola atención produce un único patrón de pesos por token. Con varias cabezas, cada una puede fijarse en algo distinto, por ejemplo una en la palabra anterior, otra en el sujeto de la oración y otra en signos de puntuación.</p>`,
  how: `<p>No hay pesos nuevos. Las cabezas salen de partir las columnas de Q, K y V.</p>
  <div class="formula">[b, T, 768] → view → [b, T, 12, 64] → transpose(1, 2) → [b, 12, T, 64]</div>
  <p>Después del <code>transpose</code> la dimensión de cabezas queda como si fuera parte del batch, y <code>queries @ keys.transpose(2, 3)</code> calcula las 12 matrices de scores en una sola operación.</p>
  <p>La condición <code>d_out % num_heads == 0</code> asegura que el reparto sea exacto. 768 / 12 = 64.</p>`,
  shapes: [['queries', '[b, T, 768]'], ['.view(b, T, 12, 64)', '[b, T, 12, 64]'], ['.transpose(1, 2)', '[b, 12, T, 64]']],
  params: '<p>No tiene parámetros. Es solo un cambio de forma.</p>',
  code: `
self.head_dim = d_out // num_heads          # 768 // 12 = 64
keys = keys.view(b, num_tokens, self.num_heads, self.head_dim)
keys = keys.transpose(1, 2)                 # [b, 12, T, 64]`,
  keys: ['Más cabezas significa cabezas más angostas. El costo total no cambia.', '<code>view</code> no copia datos, solo reinterpreta la forma.'],
  related: ['concat_proj', 'scores'],
},

scores: {
  title: 'Attention scores', short: 'Q · Kᵀ', part: 'DOT-QK', hue: 'attn', sub: 'producto punto',
  tagline: 'Compara la query de cada token con la key de cada token usando el producto punto.',
  widget: 'dotProduct',
  labIntro: 'Arrastra la query (cian) y las keys. El producto punto es grande cuando los vectores apuntan en la misma dirección, cero cuando son perpendiculares y negativo cuando son opuestos. A la derecha está cómo quedarían los pesos después del softmax.',
  purpose: `<p>El score mide qué tan relevante es cada token para el token que pregunta. Un score alto se convertirá en un peso alto después del softmax.</p>`,
  how: `<div class="formula">score(i, j) = qᵢ · kⱼ = Σ qᵢₘ kⱼₘ = |qᵢ| |kⱼ| cos θ</div>
  <p>Con matrices se calculan todos a la vez. <code>queries @ keys.transpose(2, 3)</code> produce una matriz de T × T por cabeza. La fila i contiene los scores del token i contra todos los demás.</p>
  <p>La matriz no es simétrica. score(i, j) usa la query de i y la key de j, que salen de matrices distintas.</p>`,
  shapes: [['queries', '[b, 12, T, 64]'], ['keys.transpose(2, 3)', '[b, 12, 64, T]'], ['attn_scores', '[b, 12, T, T]']],
  code: `attn_scores = queries @ keys.transpose(2, 3)`,
  keys: ['El producto punto combina dirección y tamaño de los vectores.', 'Todavía no son pesos. Pueden ser negativos y no suman 1.'],
  related: ['scale', 'softmax', 'qkv'],
},

scale: {
  title: 'Escalado por √dₖ', short: '÷ √dₖ', part: 'SCL-8', hue: 'attn', sub: '√64 = 8',
  tagline: 'Divide los scores por la raíz de la dimensión de cada cabeza para que el softmax no se sature.',
  widget: 'scaling',
  labIntro: 'Sube la dimensión <b>dₖ</b>. Con vectores aleatorios, la dispersión de los productos punto crece como √dₖ. Mira el softmax sin escalar: casi todo el peso cae en un solo token. Con el escalado la distribución se mantiene suave.',
  purpose: `<p>Cuando los scores son muy grandes, el softmax se vuelve casi one-hot. En esa zona su gradiente es casi cero y la atención deja de aprender. Dividir por √dₖ mantiene los scores en una escala que no depende de la dimensión.</p>`,
  how: `<p>Si las componentes de q y k son independientes con media 0 y varianza 1, el producto punto es una suma de dₖ términos con varianza 1. Su varianza total es dₖ.</p>
  <div class="formula">Var(q · k) = dₖ   ⟹   Var(q · k / √dₖ) = 1</div>
  <p>En GPT-2, dₖ = 64, así que se divide por 8. Este es el "scaled" de <i>scaled dot-product attention</i>.</p>`,
  code: `attn_weights = torch.softmax(attn_scores / keys.shape[-1]**0.5, dim=-1)`,
  keys: ['Se usa la dimensión de cada cabeza (64), la de todo el modelo (768) no.', 'En el código el escalado va dentro del softmax, después de aplicar la máscara. Dividir −∞ por 8 sigue dando −∞.'],
  related: ['softmax', 'scores'],
},

mask: {
  title: 'Máscara causal', short: 'Causal mask', part: 'MSK-TRIU', hue: 'attn', sub: '−∞ sobre la diagonal',
  tagline: 'Pone −∞ en los scores de los tokens futuros para que después del softmax su peso sea exactamente 0.',
  widget: 'causalMask',
  labIntro: 'Recorre los tres pasos con los botones. Los scores son aleatorios. La máscara reemplaza todo lo que está sobre la diagonal por −∞ y el softmax lo convierte en 0. Haz click en una fila para ver qué tokens puede mirar ese token.',
  purpose: `<p>El modelo se entrena para predecir el siguiente token en todas las posiciones a la vez. Si la posición 2 pudiera ver la posición 3, estaría copiando la respuesta. La máscara impide mirar al futuro y así una sola pasada entrega T ejemplos de entrenamiento válidos.</p>`,
  how: `<p><code>torch.triu(ones, diagonal=1)</code> crea una matriz con unos encima de la diagonal. Se convierte a booleano y <code>masked_fill_</code> pone −∞ en esas posiciones.</p>
  <div class="formula">e<sup>−∞</sup> = 0</div>
  <p>Como softmax exponencia, los −∞ se vuelven 0 y las probabilidades se reparten solo entre los tokens visibles. El capítulo 3 mostró otra forma (anular después del softmax y renormalizar), que da el mismo resultado y es menos eficiente.</p>
  <p>La máscara se guarda con <code>register_buffer</code>. Así se mueve a la GPU junto con el modelo y no se trata como un parámetro entrenable. Se crea de 1024 × 1024 y se recorta a <code>[:T, :T]</code>.</p>`,
  shapes: [['self.mask', '[1024, 1024]'], ['mask_bool[:T, :T]', '[T, T]'], ['attn_scores', '[b, 12, T, T]']],
  code: `
self.register_buffer("mask", torch.triu(torch.ones(context_length, context_length), diagonal=1))

mask_bool = self.mask.bool()[:num_tokens, :num_tokens]
attn_scores.masked_fill_(mask_bool, -torch.inf)`,
  keys: ['Token t ve las posiciones 0..t, él incluido.', 'El primer token solo se puede mirar a sí mismo, su fila es [1, 0, 0, ...].'],
  related: ['softmax', 'special'],
},

softmax: {
  title: 'Softmax', short: 'Softmax', part: 'SMX-EXP', hue: 'out', sub: 'puntajes → probabilidades',
  tagline: 'Convierte una lista de números cualesquiera en valores positivos que suman 1.',
  widget: 'softmaxLab',
  labIntro: 'Mueve los logits. Las probabilidades siempre suman 1 y el orden se conserva. Prueba <b>sumar 5 a todos</b>, nada cambia. Luego mueve la temperatura. Con T baja el máximo se lleva casi todo y con T alta la distribución se aplana.',
  purpose: `<p>Aparece en dos lugares del GPT. En la atención convierte cada fila de scores en pesos. En la salida convierte los 50 257 logits en una distribución de probabilidad sobre el siguiente token.</p>`,
  how: `<div class="formula">softmax(z)ᵢ = e<sup>zᵢ / T</sup> / Σⱼ e<sup>zⱼ / T</sup></div>
  <ul><li>La exponencial hace todo positivo y exagera las diferencias.</li><li>Dividir por la suma hace que el total sea 1.</li><li>Sumar la misma constante a todos los z no cambia el resultado. PyTorch aprovecha esto y resta el máximo antes de exponenciar para evitar overflow.</li><li>Es monótona, así que el argmax de los logits es el mismo que el de las probabilidades.</li></ul>
  <p>La temperatura T se usa al generar texto (capítulo 5). En la atención siempre es 1.</p>`,
  code: `
attn_weights = torch.softmax(attn_scores / keys.shape[-1]**0.5, dim=-1)

probas = torch.softmax(logits, dim=-1)   # en la salida del modelo`,
  keys: ['dim=-1: se normaliza cada fila por separado.', 'La loss de entrenamiento (cross entropy) incluye un log-softmax internamente.'],
  related: ['scale', 'mask', 'decoding', 'layernorm'],
},

attn_dropout: {
  title: 'Dropout de atención', short: 'Attn dropout', part: 'DRP-ATT', hue: 'attn', sub: 'sobre los pesos',
  tagline: 'Apaga al azar algunos pesos de atención durante el entrenamiento, es decir, algunas conexiones entre tokens.',
  widget: 'attnDropout',
  labIntro: 'Cada fila es la distribución de atención de un token. Con dropout algunas conexiones se apagan y el resto se multiplica por 1/(1−p). Mira que en entrenamiento las filas dejan de sumar exactamente 1.',
  purpose: `<p>Evita que el modelo dependa demasiado de unos pocos pares de tokens. En cada paso de entrenamiento algunos tokens quedan "invisibles" para otros, y el modelo aprende a usar varias fuentes de contexto.</p>`,
  how: `<p>Es el mismo <code>nn.Dropout</code> de siempre, aplicado al tensor de pesos <code>[b, 12, T, T]</code> después del softmax y antes de multiplicar por V.</p>
  <p>Después del dropout las filas ya no suman 1, pero en valor esperado sí. En evaluación no se aplica.</p>`,
  code: `
self.dropout = nn.Dropout(dropout)
attn_weights = self.dropout(attn_weights)`,
  keys: ['Se aplica a pesos, los values quedan intactos.', 'Solo en entrenamiento.'],
  related: ['dropout', 'context'],
},

context: {
  title: 'Vectores de contexto', short: 'pesos · V', part: 'CTX-SUM', hue: 'attn', sub: 'promedio ponderado',
  tagline: 'Cada token obtiene un nuevo vector que es la suma de los values de los tokens visibles, ponderados por los pesos de atención.',
  widget: 'contextSum',
  labIntro: 'Hay cuatro values en el plano (puedes arrastrarlos). Ajusta los pesos de atención con los sliders, se normalizan para sumar 1. El vector de contexto (blanco) es la suma de cada value escalado por su peso, y siempre queda dentro de la región que forman los values.',
  purpose: `<p>Aquí se materializa la comunicación entre tokens. El vector resultante mezcla información de todo el contexto anterior según lo relevante que sea cada token.</p>`,
  how: `<div class="formula">zᵢ = Σⱼ αᵢⱼ vⱼ</div>
  <p>Con matrices es <code>attn_weights @ values</code>. Luego <code>transpose(1, 2)</code> devuelve las cabezas a su lugar, dejando <code>[b, T, 12, 64]</code>, listo para concatenar.</p>
  <p>Como los pesos son positivos y suman 1, el resultado es una combinación convexa. Si un peso vale 1, el contexto es exactamente ese value.</p>`,
  shapes: [['attn_weights', '[b, 12, T, T]'], ['values', '[b, 12, T, 64]'], ['attn_weights @ values', '[b, 12, T, 64]'], ['.transpose(1, 2)', '[b, T, 12, 64]']],
  code: `context_vec = (attn_weights @ values).transpose(1, 2)`,
  keys: ['Es un promedio ponderado. No agrega información nueva, la reúne.', 'Cada cabeza produce su propio contexto de 64 dimensiones.'],
  related: ['concat_proj', 'qkv'],
},

concat_proj: {
  title: 'Concatenar y out_proj', short: 'Concat + out_proj', part: 'CAT-PROJ', hue: 'attn', sub: '12×64 → 768 → 768',
  tagline: 'Pega los contextos de las 12 cabezas en un vector de 768 y lo pasa por una capa lineal que mezcla lo que encontró cada cabeza.',
  widget: 'concatProj',
  labIntro: 'Cada color es la salida de una cabeza. Al concatenar, cada cabeza ocupa su propio tramo del vector. <code>out_proj</code> mezcla los tramos. Pasa el mouse sobre una salida para ver cuánto aporta cada cabeza a ese valor.',
  purpose: `<p>Después de concatenar, la información de cada cabeza sigue aislada en su tramo de 64 posiciones. La proyección de salida permite que cada una de las 768 dimensiones finales combine lo que encontraron todas las cabezas.</p>`,
  how: `<div class="formula">[b, T, 12, 64] → contiguous().view(b, T, 768) → out_proj → [b, T, 768]</div>
  <p><code>contiguous()</code> hace falta porque después de <code>transpose</code> los datos ya no están ordenados en memoria de la forma que <code>view</code> necesita.</p>
  <p><code>out_proj</code> es una <code>nn.Linear(768, 768)</code> con bias. Es la única capa de la atención con bias en la configuración del libro.</p>`,
  shapes: [['context_vec', '[b, T, 12, 64]'], ['.contiguous().view(b, T, 768)', '[b, T, 768]'], ['out_proj(...)', '[b, T, 768]']],
  params: '<p>768 × 768 + 768 = <b>590 592</b>.</p>',
  code: `
context_vec = context_vec.contiguous().view(b, num_tokens, self.d_out)
context_vec = self.out_proj(context_vec)`,
  keys: ['Concatenar no mezcla nada. La mezcla ocurre en out_proj.', 'La salida vuelve a tener 768 para poder sumarse en el shortcut.'],
  related: ['heads', 'shortcut'],
},

/* =====================================================================  SHORTCUT */
shortcut: {
  title: 'Shortcut connection', short: 'Shortcut (+)', part: 'RES-ADD', hue: 'res', sub: 'x + F(x)',
  tagline: 'Suma la entrada de una subcapa a su salida. Crea un camino directo por el que el gradiente llega sin atenuarse a las primeras capas.',
  widget: 'gradFlow',
  labIntro: 'Esta es una red pequeña real (capas de 3 neuronas), calculada en tu navegador con backpropagation manual, igual que el ejemplo del libro. Cada barra es el gradiente medio de los pesos de una capa. Sube la profundidad, cambia la activación y activa o desactiva los shortcuts.',
  purpose: `<p>En redes profundas el gradiente se multiplica por la derivada de cada capa al viajar hacia atrás. Si esas derivadas son menores que 1, el producto se encoge exponencialmente y las primeras capas casi no aprenden (<b>vanishing gradient</b>). Los shortcuts, propuestos en ResNet (2015), resuelven esto.</p>`,
  how: `<div class="formula">y = x + F(x)   ⟹   ∂y/∂x = I + ∂F/∂x</div>
  <p>El término identidad <b>I</b> significa que, pase lo que pase con F, una copia del gradiente atraviesa la suma sin cambios. Con 12 bloques hay un camino directo desde la loss hasta los embeddings.</p>
  <p>También cambia cómo se entiende el modelo. Cada subcapa aprende una corrección Δ que se suma a x. Al inicio, si F produce valores pequeños, el bloque se comporta casi como la identidad, lo que es un buen punto de partida.</p>
  <p>Para poder sumar, F(x) debe tener la misma forma que x. Esa es otra razón por la que todo el bloque conserva 768 dimensiones.</p>
  <div class="callout">El libro obtiene gradientes medios de ≈0.0002 a 0.005 sin shortcut y de ≈0.22 a 1.33 con shortcut, en una red de 5 capas con GELU.</div>`,
  code: `
class ExampleDeepNeuralNetwork(nn.Module):
    def __init__(self, layer_sizes, use_shortcut):
        super().__init__()
        self.use_shortcut = use_shortcut
        self.layers = nn.ModuleList([
            nn.Sequential(nn.Linear(layer_sizes[i], layer_sizes[i + 1]), GELU())
            for i in range(len(layer_sizes) - 1)])

    def forward(self, x):
        for layer in self.layers:
            layer_output = layer(x)
            if self.use_shortcut and x.shape == layer_output.shape:
                x = x + layer_output
            else:
                x = layer_output
        return x`,
  keys: ['No agrega parámetros.', 'Requiere que entrada y salida tengan la misma forma.', 'Hay 24 shortcuts en el modelo, dos por bloque.'],
  related: ['block', 'ln_prepost', 'gelu'],
},

/* =====================================================================  FEED FORWARD */
ff: {
  title: 'Feed forward (MLP)', short: 'Feed forward', part: 'FFN-3072', hue: 'ff', sub: '768 → 3072 → 768',
  tagline: 'Una red neuronal pequeña que procesa el vector de cada token por separado. Expande a 3072, aplica GELU y vuelve a 768.',
  labHint: 'Red en miniatura con neuronas que se encienden según el token.',
  widget: 'ffNetwork',
  labIntro: 'Versión en miniatura (8 → 32 → 8) con pesos aleatorios. Elige un token y mira qué neuronas ocultas se encienden después de GELU. Desactiva GELU para comprobar que dos capas lineales seguidas equivalen a una sola matriz.',
  purpose: `<p>La atención reúne información del contexto. La feed forward procesa ese vector enriquecido. Una forma de pensar cada una de las 3072 neuronas del medio es como un detector de un patrón ("verbo en pasado", "habla de un lugar"). GELU deja pasar los detectores que respondieron y la segunda capa traduce esa lista de vuelta a 768 números.</p>
  <p>Una buena parte de lo que el modelo "sabe" sobre el mundo queda guardado en estas capas.</p>`,
  how: `<div class="formula">FF(x) = W₂ · GELU(W₁ x + b₁) + b₂</div>
  <p>Se aplica igual a cada posición. Para la capa lineal, <code>[b, T, 768]</code> es simplemente un montón de vectores de 768.</p>
  <p>El factor 4 de <code>4 * emb_dim</code> es una elección de diseño del transformer original que GPT-2 mantiene.</p>
  <table class="shapes"><tr><td>atención</td><td>mira todos los tokens anteriores</td></tr><tr><td>feed forward</td><td>mira un token a la vez</td></tr></table>`,
  shapes: [['x', '[b, T, 768]'], ['Linear 1', '[b, T, 3072]'], ['GELU', '[b, T, 3072]'], ['Linear 2', '[b, T, 768]']],
  params: '<p>768 × 3072 + 3072 + 3072 × 768 + 768 = <b>4 722 432</b> por bloque. Por 12 bloques son ≈ 56.7 M, casi la mitad de los 124 M.</p>',
  code: `
class FeedForward(nn.Module):
    def __init__(self, cfg):
        super().__init__()
        self.layers = nn.Sequential(
            nn.Linear(cfg["emb_dim"], 4 * cfg["emb_dim"]),
            GELU(),
            nn.Linear(4 * cfg["emb_dim"], cfg["emb_dim"]),
        )

    def forward(self, x):
        return self.layers(x)`,
  keys: ['Sin la no linealidad, las dos capas se reducen a una sola matriz.', 'Entrada y salida de 768 para poder sumar en el shortcut.', 'Es la parte más pesada de cada bloque.'],
  related: ['mha', 'block'],
  layout: {
    items: [
      { k: 'xin', kind: 'io', label: 'x', sub: '768 · un token', x: 2, y: 42, w: 14, h: 16 },
      { id: 'lin_up', x: 24, y: 36, w: 28, h: 28 },
      { id: 'gelu', x: 62, y: 22, w: 34, h: 56, big: true },
      { id: 'lin_down', x: 106, y: 36, w: 28, h: 28 },
      { k: 'out', kind: 'io', label: 'Δ', sub: '768 · al shortcut', x: 142, y: 42, w: 15, h: 16 },
    ],
    links: [['xin', 'lin_up'], ['lin_up', 'gelu'], ['gelu', 'lin_down'], ['lin_down', 'out']],
    annos: [{ x: 64, y: 82, t: '3072 activaciones por token', cls: 'gold' }, { x: 24, y: 68, t: 'expande × 4' }, { x: 106, y: 68, t: 'contrae' }, { x: 24, y: 29, t: '2 362 368 params' }, { x: 106, y: 29, t: '2 360 064 params' }],
  },
},

lin_up: {
  title: 'Linear 768 → 3072', short: 'Linear ↑', part: 'LIN-UP', hue: 'ff', sub: '768 → 3072',
  tagline: 'Primera capa de la feed forward. Calcula 3072 combinaciones lineales distintas de los 768 valores del token.',
  widget: 'linearLab', widgetOpts: { dir: 'up' },
  labIntro: 'Versión en miniatura de 4 → 12. Mueve la entrada. Pasa el mouse sobre una neurona de salida para ver su fila de pesos y el cálculo completo. Cada salida es un producto punto entre la entrada y una fila de W, más el bias.',
  purpose: `<p>Lleva el vector a un espacio más grande donde caben más patrones. Cada neurona de salida mide qué tanto se parece la entrada a una dirección particular (su fila de pesos).</p>`,
  how: `<div class="formula">h = x Wᵀ + b,   W ∈ ℝ<sup>3072×768</sup></div>
  <p>PyTorch guarda el peso como <code>[out_features, in_features]</code> y calcula <code>x @ W.T + b</code>. La inicialización por defecto es uniforme en ±1/√768.</p>`,
  params: '<p>768 × 3072 + 3072 = <b>2 362 368</b>.</p>',
  code: `nn.Linear(cfg["emb_dim"], 4 * cfg["emb_dim"])   # weight: [3072, 768], bias: [3072]`,
  keys: ['Cada salida es un producto punto con una fila de pesos.', 'Sin activación después, esta expansión no aportaría nada.'],
  related: ['gelu', 'lin_down', 'qkv'],
},

gelu: {
  title: 'GELU', short: 'GELU', part: 'ACT-GELU', hue: 'ff', sub: 'x · Φ(x)',
  tagline: 'La función de activación de GPT-2. Parecida a ReLU, pero suave y con una pequeña cola negativa.',
  widget: 'geluPlot',
  labIntro: 'Mueve el mouse sobre la gráfica para leer valores. Compara GELU con ReLU, activa su derivada y la curva Φ(x). La versión con tanh (la del libro) y la exacta con erf casi se superponen.',
  purpose: `<p>Introduce la no linealidad sin la cual la feed forward sería una sola matriz. Frente a ReLU tiene dos ventajas. Es suave en todas partes, lo que facilita la optimización, y deja pasar un poco de los valores negativos cercanos a 0, así esas neuronas siguen recibiendo gradiente.</p>`,
  how: `<div class="formula">GELU(x) = x · Φ(x)</div>
  <p>Φ es la función de distribución acumulada de la normal estándar. Se puede leer como "multiplica x por la probabilidad de que una normal sea menor que x". Para x muy positivo Φ ≈ 1 y GELU ≈ x. Para x muy negativo Φ ≈ 0 y GELU ≈ 0.</p>
  <p>GPT-2 usa una aproximación con tanh que era más barata de calcular.</p>
  <div class="formula">GELU(x) ≈ 0.5 x (1 + tanh(√(2/π) (x + 0.044715 x³)))</div>
  <p>El mínimo está cerca de x ≈ −0.75, donde vale ≈ −0.17.</p>`,
  code: `
class GELU(nn.Module):
    def __init__(self):
        super().__init__()

    def forward(self, x):
        return 0.5 * x * (1 + torch.tanh(
            torch.sqrt(torch.tensor(2.0 / torch.pi)) *
            (x + 0.044715 * torch.pow(x, 3))
        ))`,
  keys: ['No tiene parámetros.', 'Se aplica elemento a elemento sobre las 3072 activaciones.', 'Modelos más nuevos usan SwiGLU, una variante con compuertas.'],
  related: ['ff', 'shortcut'],
},

lin_down: {
  title: 'Linear 3072 → 768', short: 'Linear ↓', part: 'LIN-DN', hue: 'ff', sub: '3072 → 768',
  tagline: 'Segunda capa de la feed forward. Resume las 3072 activaciones otra vez en 768 números.',
  widget: 'linearLab', widgetOpts: { dir: 'down' },
  labIntro: 'Versión en miniatura de 12 → 4. La entrada son activaciones después de GELU, muchas cerca de 0. Pasa el mouse sobre una salida para ver qué neuronas ocultas aportan más.',
  purpose: `<p>Traduce el patrón de detectores encendidos a una corrección Δ de 768 dimensiones, que se suma a la corriente residual.</p>`,
  how: `<div class="formula">Δ = GELU(h) W₂ᵀ + b₂,   W₂ ∈ ℝ<sup>768×3072</sup></div>
  <p>Cada columna de W₂ se puede ver como el vector que una neurona oculta "escribe" en la corriente residual cuando se activa. La salida es la suma de esas escrituras ponderadas por la activación.</p>`,
  params: '<p>3072 × 768 + 768 = <b>2 360 064</b>.</p>',
  code: `nn.Linear(4 * cfg["emb_dim"], cfg["emb_dim"])   # weight: [768, 3072], bias: [768]`,
  keys: ['Las neuronas apagadas por GELU casi no aportan.', 'Su salida se suma a x en el shortcut.'],
  related: ['lin_up', 'shortcut'],
},

/* =====================================================================  SALIDA */
out_head: {
  title: 'Linear output layer', short: 'out_head', part: 'LIN-50257', hue: 'out', sub: '768 → 50257',
  tagline: 'Proyecta el vector final de cada token a 50 257 logits, un puntaje por cada token del vocabulario.',
  labHint: 'Elige el siguiente token a partir de los logits, con temperatura y top-k.',
  widget: 'nextToken',
  labIntro: 'El modelo procesó "Every effort moves you". La salida tiene una fila de logits por posición, pero para generar solo se usa la última. Aquí ves un vocabulario reducido con logits de ejemplo. Elige entre argmax (lo que hace <code>generate_text_simple</code>) o muestreo con temperatura y top-k.',
  purpose: `<p>Convierte la representación interna del modelo en una predicción concreta sobre el vocabulario. Cada logit dice qué tan compatible es el vector final con cada token posible.</p>`,
  how: `<div class="formula">logits = final_norm(x) · W<sub>out</sub>ᵀ,   W<sub>out</sub> ∈ ℝ<sup>50257×768</sup></div>
  <p>No tiene bias. Se aplica a todas las posiciones, así que la salida es <code>[b, T, 50257]</code>. Para generar se toma <code>logits[:, -1, :]</code>.</p>
  <p>El GPT-2 original reutiliza la matriz de <code>tok_emb</code> como <code>W<sub>out</sub></code> (weight tying) y ahorra 38.6 M de parámetros. El libro usa matrices separadas porque reporta mejores resultados.</p>`,
  shapes: [['entrada', '[b, T, 768]'], ['W_out', '[50257, 768]'], ['logits', '[b, T, 50257]'], ['logits[:, -1, :]', '[b, 50257]']],
  params: '<p>768 × 50 257 = <b>38 597 376</b>.</p>',
  code: `
self.out_head = nn.Linear(cfg["emb_dim"], cfg["vocab_size"], bias=False)
logits = self.out_head(x)                  # [batch, seq_len, 50257]

# weight tying del GPT-2 original:
# self.out_head.weight = self.tok_emb.weight`,
  keys: ['Los logits todavía no son probabilidades.', 'Es tan grande como tok_emb.', 'En entrenamiento se usan todas las filas, al generar solo la última.'],
  related: ['tok_emb', 'final_norm'],
  layout: {
    items: [
      { k: 'xin', kind: 'io', label: 'x', sub: 'final_norm · [b,T,768]', x: 2, y: 41, w: 18, h: 18 },
      { id: 'logits', x: 28, y: 34, w: 30, h: 32, big: true },
      { id: 'softmax', x: 66, y: 38, w: 24, h: 24 },
      { id: 'decoding', x: 98, y: 34, w: 30, h: 32, big: true },
      { k: 'tok', kind: 'io', label: '"forward"', sub: 'nuevo token', x: 136, y: 42, w: 21, h: 16 },
    ],
    links: [['xin', 'logits'], ['logits', 'softmax'], ['softmax', 'decoding'], ['decoding', 'tok']],
    annos: [{ x: 28, y: 70, t: '[b, T, 50257]' }, { x: 98, y: 70, t: 'solo la última posición', cls: 'gold' }, { x: 100, y: 22, t: 'el token vuelve a la entrada ↺', cls: 'res' }],
  },
},

logits: {
  title: 'Logits', short: 'W_out · x', part: 'LOGIT', hue: 'out', sub: '50257 productos punto',
  tagline: 'Cada logit es el producto punto entre el vector final del token y la fila de W_out de un token del vocabulario.',
  widget: 'logitsDot',
  labIntro: 'Cada fila de la matriz es el vector de salida de un token. El logit de cada token es su producto punto con <b>h</b>. Mueve h (dos de sus componentes) y mira cómo cambia el ranking. Activa weight tying para ver que la misma matriz podría servir de embedding de entrada.',
  purpose: `<p>Muestra que la capa de salida funciona como una comparación. El modelo produce un vector h y pregunta "¿a qué token del vocabulario se parece más?". El token con la fila más alineada gana.</p>`,
  how: `<div class="formula">logitᵢ = h · wᵢ</div>
  <p>Con weight tying, wᵢ es el mismo vector que se usa para representar el token i en la entrada. Eso tiene una lectura bonita: el modelo predice tokens cuyo embedding se parece a su estado final.</p>
  <table class="shapes"><tr><td>sin compartir</td><td>163 009 536</td></tr><tr><td>con weight tying</td><td>124 412 160</td></tr><tr><td>diferencia</td><td>38 597 376</td></tr></table>`,
  code: `
logits = x @ self.out_head.weight.T        # lo mismo que self.out_head(x)
print(sum(p.numel() for p in model.parameters()))                  # 163,009,536
print(sum(p.numel() for p in model.parameters())
      - sum(p.numel() for p in model.out_head.parameters()))       # 124,412,160`,
  keys: ['Un logit alto significa un token compatible con el estado final.', 'Sumar una constante a todos los logits no cambia las probabilidades.'],
  related: ['tok_emb', 'softmax', 'out_head'],
},

decoding: {
  title: 'Generación de texto', short: 'Decoding', part: 'GEN-LOOP', hue: 'io', sub: 'argmax · loop',
  tagline: 'El bucle que convierte un predictor del siguiente token en un generador de texto.',
  widget: 'generationLoop',
  labIntro: 'Un modelo de juguete (conteos de pares de palabras de un corpus corto) hace el papel del GPT. Pulsa <b>paso</b> para generar un token. Mira la ventana de contexto: cuando la secuencia supera <code>context_size</code>, los tokens más viejos quedan fuera. Prueba greedy y después muestreo con temperatura y top-k.',
  purpose: `<p>El GPT solo sabe responder "¿cuál es el siguiente token?". Para escribir una frase completa se repite la pregunta, agregando cada vez el token elegido a la entrada.</p>`,
  how: `<ul><li>Recortar la entrada a los últimos <code>context_size</code> tokens.</li><li>Pasarla por el modelo y tomar los logits de la última posición.</li><li>Elegir un token. <code>generate_text_simple</code> usa argmax (greedy decoding).</li><li>Concatenarlo a la secuencia y repetir.</li></ul>
  <p>Greedy siempre elige lo más probable y tiende a repetir frases. En el capítulo 5 se agregan temperatura y top-k para muestrear con algo de variedad.</p>
  <p>Con el modelo sin entrenar del libro, "Hello, I am" se convierte en "Hello, I am Featureiman Byeswickattribute argue". El bucle funciona, falta entrenar.</p>`,
  shapes: [['idx', '[b, T]'], ['idx[:, -context_size:]', '[b, ≤ context_size]'], ['logits[:, -1, :]', '[b, 50257]'], ['idx_next', '[b, 1]'], ['torch.cat(idx, idx_next)', '[b, T + 1]']],
  code: `
def generate_text_simple(model, idx, max_new_tokens, context_size):
    for _ in range(max_new_tokens):
        idx_cond = idx[:, -context_size:]
        with torch.no_grad():
            logits = model(idx_cond)
        logits = logits[:, -1, :]
        probas = torch.softmax(logits, dim=-1)
        idx_next = torch.argmax(probas, dim=-1, keepdim=True)
        idx = torch.cat((idx, idx_next), dim=1)
    return idx

model.eval()   # sin dropout al generar`,
  keys: ['Cada token nuevo requiere una pasada completa del modelo.', 'El softmax antes del argmax no cambia el resultado, pero deja las probabilidades listas para muestrear.', 'model.eval() desactiva el dropout.'],
  related: ['softmax', 'special', 'out_head'],
},
};
