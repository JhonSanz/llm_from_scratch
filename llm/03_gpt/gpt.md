# Implementing a GPT model from scratch to generate text

para empezar GPT es (generative pretained transformer) y es una deep neural network architecture diseñada para generar un token a la vez

![alt text](image.png)

hasta ahora hemos manejado dimensiones pequeñas para los embeddings solo para propósitos de visualización 

In the context of deep learning and LLMs like GPT, the term “parameters” refers to the trainable weights of the model. These weights are essentially the internal variables of the model that are adjusted and optimized during the training process to minimize a specific loss function. This optimization allows the model to learn from the training data.

para este ejemplo entrenaremos un GPT-2. Versiones mas avanzadas requieren un poder de computo industrial

```python
GPT_CONFIG_124M = {
    # refers to a vocabulary of 50,257 words, as used by the BPE tokenizer
    "vocab_size": 50257,
    # denotes the maximum number of input tokens the model can handle via the positional embeddings
    "context_length": 1024,
    # represents the embedding size, transforming each token into a 768-dimensional vector
    "emb_dim": 768,
    # indicates the count of attention heads in the multi-head attention mechanism
    "n_heads": 12,
    # specifies the number of transformer blocks in the model
    "n_layers": 12,
    # indicates the intensity of the dropout
    "drop_rate": 0.1,
    # determines whether to include a bias vector in the Linear layers of the multi-head attention for query, key, and value computations
    "qkv_bias": False        # Query-Key-Value bias
}
```

![alt text](image-1.png)


# 1 GPT BACKBONE

El libro arma primero el modelo completo con piezas vacías (Dummy) para ver el recorrido de los datos, y después reemplaza cada pieza por la real

```python
import torch
import torch.nn as nn

class DummyGPTModel(nn.Module):
    def __init__(self, cfg):
        super().__init__()
        self.tok_emb = nn.Embedding(cfg["vocab_size"], cfg["emb_dim"])
        self.pos_emb = nn.Embedding(cfg["context_length"], cfg["emb_dim"])
        self.drop_emb = nn.Dropout(cfg["drop_rate"])
        # n_layers bloques transformer, uno detrás de otro
        self.trf_blocks = nn.Sequential(
            *[DummyTransformerBlock(cfg)
              for _ in range(cfg["n_layers"])]
        )
        self.final_norm = DummyLayerNorm(cfg["emb_dim"])
        self.out_head = nn.Linear(
            cfg["emb_dim"], cfg["vocab_size"], bias=False
        )

    def forward(self, in_idx):
        batch_size, seq_len = in_idx.shape
        tok_embeds = self.tok_emb(in_idx)       # [batch, seq_len, 768]
        pos_embeds = self.pos_emb(              # [seq_len, 768]
            torch.arange(seq_len, device=in_idx.device)
        )
        x = tok_embeds + pos_embeds             # [batch, seq_len, 768]
        x = self.drop_emb(x)
        x = self.trf_blocks(x)
        x = self.final_norm(x)
        logits = self.out_head(x)               # [batch, seq_len, 50257]
        return logits


# Por ahora devuelve lo mismo que recibe, aquí irá el bloque transformer real
class DummyTransformerBlock(nn.Module):
    def __init__(self, cfg):
        super().__init__()

    def forward(self, x):
        return x


# También vacía, los parámetros imitan la interfaz de la LayerNorm real
class DummyLayerNorm(nn.Module):
    def __init__(self, normalized_shape, eps=1e-5):
        super().__init__()

    def forward(self, x):
        return x
```

### Claude dice: qué hace el forward

El `forward` es el recorrido completo desde los token IDs hasta los puntajes del siguiente token. Reúne lo que vimos en los capítulos anteriores con algunas piezas nuevas.

| paso | de dónde viene |
|---|---|
| `tok_emb` | el lookup de token embeddings, ahora con una matriz de 50257 × 768 |
| `pos_emb` | los embeddings posicionales absolutos |
| `tok_embeds + pos_embeds` | los `input_embeddings` |
| `drop_emb` | el dropout que vimos en atención, aplicado aquí a los embeddings de entrada |
| `trf_blocks` | nuevo, son 12 bloques y cada uno tendrá adentro la `MultiHeadAttention` |
| `final_norm` | nuevo, layer normalization |
| `out_head` | nuevo, convierte cada vector de 768 en 50257 puntajes, uno por token del vocabulario |

Esos puntajes se llaman **logits** y todavía están sin normalizar. Al pasarlos por softmax se vuelven probabilidades.

**Dónde está la atención**

Queda dentro de `trf_blocks`, porque cada bloque tiene su propio `forward`. Cuando el bloque esté completo se verá más o menos así:

```python
# forward de UN bloque transformer (simplificado)
def forward(self, x):
    x = x + self.att(self.norm1(x))   # la MultiHeadAttention
    x = x + self.ff(self.norm2(x))    # red feed forward
    return x
```

Como el bloque Dummy solo hace `return x`, en esta versión los tokens pasan por el modelo sin intercambiar información entre ellos.

**Por qué las capas se llaman como funciones**

`self.drop_emb` es un objeto que se crea una sola vez en `__init__` y se usa en cada `forward`. Se puede llamar con paréntesis porque `nn.Module` define el método `__call__` de Python, que termina ejecutando el `forward` de esa capa. Con el modelo pasa lo mismo, `model(batch)` ejecuta el `forward` de `DummyGPTModel`.

Las capas se crean en `__init__` porque muchas guardan pesos, y esos pesos tienen que conservarse entre una llamada y otra para poder entrenarse.

**Por qué se sobreescribe `x`**

La salida de cada capa es la entrada de la siguiente. Como el valor anterior ya no se necesita en el código, se reutiliza el nombre. Estas dos formas son equivalentes:

```python
x = self.drop_emb(x)
x = self.trf_blocks(x)

x2 = self.drop_emb(x1)
x3 = self.trf_blocks(x2)
```

`nn.Sequential` hace lo mismo por dentro, le pasa `x` al primer bloque, el resultado al segundo y así hasta el 12. Reasignar `x` no afecta el entrenamiento porque PyTorch guarda aparte el grafo de operaciones que necesita `loss.backward()`.

**Qué queda fuera del forward**

La tokenización ocurre antes, por eso `in_idx` ya llega como números. La elección del siguiente token ocurre después, cuando otro código toma los logits para generar texto o para calcular la loss.

# 2 LAYER NORMALIZATION

Continuando con los elementos necesarios encontramos esta capa, y es muy improtante no confundir con la normalización que hicimos en el mecanismo de antención

|                           | Softmax en la atención                    | Layer normalization                                  |
|---------------------------|-------------------------------------------|------------------------------------------------------|
| Qué normaliza             | los attention scores                      | el vector de cada token (sus 768 valores)            |
| Resultado                 | pesos positivos que suman 1               | valores con media 0 y varianza 1                     |
| Para qué sirve            | decidir cuánta atención recibe cada token | mantener los números en un rango estable al entrenar |
| ¿Tiene pesos entrenables? | No                                        | Sí, scale y shift                                    |

En resumen esta capa ataca los problemas de deep learning networks relacionados a los exploding gradients. Es una situación donde el proceso de aprendizaje tiene problemas para ajustar los pesos y establecer los parámetros de la red. Entonces esta capa de normalización mejora la estabilidad y la eficiencia del entrenamiento de la red

"The main idea behind layer normalization is to adjust the activations (outputs) of a neural network layer to have a mean of 0 and a variance of 1, also known as unit variance. This adjustment speeds up the convergence to effective weights and ensures consistent, reliable training"

layer normalization is typically applied before and after the multi-head attention module, and before the final output layer

### Claude dice: el ejemplo del libro

La layer norm toma el vector de cada token, le resta su media y lo divide por su desviación estándar. Como los datos atraviesan 12 bloques seguidos, esto evita que los valores crezcan o se encojan cada vez más.

El libro lo muestra con una red de juguete que no forma parte del GPT, solo sirve para tener unos números que normalizar

```python
torch.manual_seed(123)
batch_example = torch.randn(2, 5)                    # 2 ejemplos con 5 números cada uno
layer = nn.Sequential(nn.Linear(5, 6), nn.ReLU())    # convierte 5 números en 6, ReLU cambia los negativos por 0
out = layer(batch_example)
print(out)

>> tensor([[0.2260, 0.3470, 0.0000, 0.2216, 0.0000, 0.0000],    # salida del ejemplo 1
        [0.2133, 0.2394, 0.0000, 0.5198, 0.3297, 0.0000]],      # salida del ejemplo 2
       grad_fn=<ReluBackward0>)

# dim=-1 calcula sobre la última dimensión, o sea una media y una varianza por fila
mean = out.mean(dim=-1, keepdim=True)
var = out.var(dim=-1, keepdim=True)

out_norm = (out - mean) / torch.sqrt(var)
```

Así queda la primera fila

```
antes:    [0.226, 0.347, 0.000, 0.222, 0.000, 0.000]    media 0.132, varianza 0.023
después:  [0.61,  1.41, -0.87,  0.58, -0.87, -0.87]     media 0, varianza 1
```

Cada fila se normaliza usando solo sus propios valores. En el GPT cada fila es el vector de un token, con 768 valores en lugar de 6.

> La figura 4.5 del libro dice que la varianza inicial es 0.39, pero con esos números da 0.023. Parece una errata

En cada bloque hay dos layer norms, una antes de la atención y otra antes de la feed forward. Además está `final_norm`, que se aplica una vez al salir de los 12 bloques.

```
                 token IDs  [batch, seq_len]
                     │
          ┌──────────▼──────────┐
          │ tok_emb + pos_emb   │
          │ dropout             │
          └──────────┬──────────┘
                     │  x  [batch, seq_len, 768]
                     │
   ╔═════════════════▼═════════════════════╗
   ║  BLOQUE TRANSFORMER   (se repite × 12) ║
   ║                                        ║
   ║        x ──────────────┐               ║
   ║        │               │ shortcut      ║
   ║  ┌─────▼──────┐        │               ║
   ║  │ LayerNorm 1│ ◄──────┼──── (1)       ║
   ║  └─────┬──────┘        │               ║
   ║  ┌─────▼──────┐        │               ║
   ║  │ Multi-head │        │               ║
   ║  │ attention  │        │               ║
   ║  └─────┬──────┘        │               ║
   ║     dropout            │               ║
   ║        │               │               ║
   ║       (+) ◄────────────┘               ║
   ║        │                               ║
   ║        x ──────────────┐               ║
   ║        │               │ shortcut      ║
   ║  ┌─────▼──────┐        │               ║
   ║  │ LayerNorm 2│ ◄──────┼──── (2)       ║
   ║  └─────┬──────┘        │               ║
   ║  ┌─────▼──────┐        │               ║
   ║  │ Feed       │        │               ║
   ║  │ forward    │        │               ║
   ║  └─────┬──────┘        │               ║
   ║     dropout            │               ║
   ║        │               │               ║
   ║       (+) ◄────────────┘               ║
   ║        │                               ║
   ╚════════╪═══════════════════════════════╝
            │
     ┌──────▼──────┐
     │ final_norm  │ ◄─────────────── (3)
     └──────┬──────┘
     ┌──────▼──────┐
     │  out_head   │
     └──────┬──────┘
            │
     logits [batch, seq_len, 50257]
```

1. **LayerNorm 1**, antes de la atención.
2. **LayerNorm 2**, antes de la feed forward. Es la que el libro llama "after the multi-head attention".
3. **final_norm**, después de los 12 bloques y antes de `out_head`. Es la pieza que hoy ocupa `DummyLayerNorm`.

En total son 12 × 2 + 1 = 25 layer norms, y cada una tiene sus propios `scale` y `shift`.

En el camino de la derecha (shortcut) la suma `(+)` recibe la `x` original, y la layer norm solo se aplica a la copia que entra a la atención o a la feed forward. Esto se llama **Pre-LayerNorm** y es lo que usa GPT-2. El transformer original de 2017 normalizaba después de la suma.


Finalmente con todo lo que hemos aprendido ya podemos reescribir la clase dummy

```python
class LayerNorm(nn.Module):
    def __init__(self, emb_dim):
        super().__init__()
        self.eps = 1e-5
        # The scale and shift are two trainable parameters (of the same dimension as the input) that the LLM automatically adjusts during training if it is determined that doing so would improve the model’s performance on its training
        self.scale = nn.Parameter(torch.ones(emb_dim))
        self.shift = nn.Parameter(torch.zeros(emb_dim))

    def forward(self, x):
        mean = x.mean(dim=-1, keepdim=True)
        var = x.var(dim=-1, keepdim=True, unbiased=False)
        norm_x = (x - mean) / torch.sqrt(var + self.eps)
        return self.scale * norm_x + self.shift
```

# 3 Implementing a feed forward network with GELU activations

*Gaussian error linear*. En esta sección el autor explora esta función de activación, que cumple un rol similar a la "ReLU" y en general todas las usadas en redes neuronales.

![alt text](image-2.png)


```python
class GELU(nn.Module):
    def __init__(self):
        super().__init__()

    def forward(self, x):
        return 0.5 * x * (1 + torch.tanh(
            torch.sqrt(torch.tensor(2.0 / torch.pi)) * 
            (x + 0.044715 * torch.pow(x, 3))
        ))
```

![alt text](image-3.png)

visualmente es una diferencia aparentemente despreciable, pero esa pequeña cola suave permite que algunos valores negativos aporten al aprendizaje. Según el texto esto a mostrado buenos resultados y es de las funciones de activación populares usadas en LLMs

```python
class FeedForward(nn.Module):
    def __init__(self, cfg):
        super().__init__()
        self.layers = nn.Sequential(
            nn.Linear(cfg["emb_dim"], 4 * cfg["emb_dim"]),
            GELU(),
            nn.Linear(4 * cfg["emb_dim"], cfg["emb_dim"]),
        )

    def forward(self, x):
        return self.layers(x)
```

the FeedForward module is a small neural network consisting of two Linear layers and a GELU activation function. In the 124-million-parameter GPT model, it receives the input batches with tokens that have an embedding size of 768 each via the GPT_CONFIG_124M dictionary where GPT_CONFIG_ 124M["emb_dim"] = 768

![alt text](image-4.png)


### Claude dice: la feed forward por dentro

La `FeedForward` es una red neuronal pequeña dentro de cada bloque transformer, y se entrena junto con el resto del GPT, con la misma loss y el mismo `loss.backward()`. Cada uno de los 12 bloques tiene la suya, con sus propios pesos.

**Expandir y contraer**

Para cada token, por separado:

```
vector del token     768 números
      │
  Linear(768 → 3072)     expande: calcula 3072 combinaciones distintas de los 768 valores
      │
  GELU                   decide cuáles de esas combinaciones se activan y cuáles quedan casi en 0
      │
  Linear(3072 → 768)     contrae: resume el resultado otra vez en 768 números
      │
vector del token     768 números
```

La entrada y la salida tienen el mismo tamaño porque el resultado se suma a la `x` original en el shortcut y luego pasa al bloque siguiente.

Una forma de leer el "richer representation space" es pensar cada una de las 3072 neuronas del medio como un detector de un patrón, por ejemplo "esto parece un verbo en pasado" o "esto habla de un lugar". GELU deja pasar los detectores que respondieron y apaga los demás, y la segunda capa traduce esa lista de detectores encendidos de vuelta a 768 números. Con más espacio en el medio caben más patrones. El 4 de `4 * emb_dim` es una elección de diseño del GPT original.

**Por qué hace falta GELU en el medio**

Dos capas lineales seguidas equivalen a una sola, porque `x @ W1 @ W2` es lo mismo que `x @ (W1 @ W2)`. Sin la GELU, expandir y contraer no ganaría nada. La no linealidad le permite aprender relaciones que una multiplicación de matrices sola no puede representar.

**Diferencia con la atención**

| | atención | feed forward |
|---|---|---|
| mira | todos los tokens anteriores | un solo token a la vez |
| hace | mezcla información entre tokens | transforma el vector de cada token |

La atención le trae a cada token el contexto de la frase, y después la feed forward procesa ese vector enriquecido, token por token.

**Cuánto pesa en el modelo**

```
Linear(768 → 3072):  768 × 3072 + 3072 = 2 362 368
Linear(3072 → 768):  3072 × 768 +  768 = 2 360 064
                                         ─────────
por bloque                               4 722 432
× 12 bloques                            ≈ 56.7 millones
```

Es casi la mitad de los 124 millones de parámetros, así que una parte grande de lo que el modelo aprende queda guardada en estas redes.

# 4 Adding shortcuts connections

orignalmente fueron propuestos para deep networks en computer vision para mitigar el problema de vanishing gradients, el cual consiste en que los gradientes se vuelven progresivamente mas pequeños al propagarse entre las capas, haciendo dificil entrenar las primeras capas

![alt text](image-5.png)

a shortcut connection creates an alternative, shorter path for the gradient to flow through the network by skipping one or more layers, which is achieved by adding the output of one layer to the output of a later layer

> Este tema es interesante y vale la pena ahondar con algun video de apoyo

# 5 Connecting attention an linear layer in a transformer block

Ahora conectamos todo lo abordado anteriormente en el trasnformer block, el cual se repite docenas de veces en el 124-million-parameter GPT-2 architecture

![alt text](image-7.png)

La figura 4.13 muestra un bloque transformer que combina varios componentes, entre ellos el módulo de atención multicabezal enmascarada (*masked multi-head attention*, ver capítulo 3) y el módulo FeedForward que implementamos anteriormente (ver sección 4.3).

Cuando un bloque transformer procesa una secuencia de entrada, cada elemento de la secuencia (por ejemplo, un token de palabra o subpalabra) se representa mediante un vector de tamaño fijo (en este caso, de 768 dimensiones). Las operaciones dentro del bloque transformer, incluidas la atención multicabezal y las capas feed forward, están diseñadas para transformar estos vectores de manera que se conserve su dimensionalidad.

La idea es que el mecanismo de autoatención (*self-attention*) del bloque de atención multicabezal identifica y analiza las relaciones entre los elementos de la secuencia de entrada. En cambio, la red feed forward modifica los datos de forma individual en cada posición. Esta combinación no solo permite una comprensión y un procesamiento más matizados de la entrada, sino que también mejora la capacidad general del modelo para manejar patrones de datos complejos.


```python
from chapter03 import MultiHeadAttention

class TransformerBlock(nn.Module):
    def __init__(self, cfg):
        super().__init__()
        self.att = MultiHeadAttention(
            d_in=cfg["emb_dim"],
            d_out=cfg["emb_dim"],
            context_length=cfg["context_length"],
            num_heads=cfg["n_heads"], 
            dropout=cfg["drop_rate"],
            qkv_bias=cfg["qkv_bias"])
        self.ff = FeedForward(cfg)
        self.norm1 = LayerNorm(cfg["emb_dim"])
        self.norm2 = LayerNorm(cfg["emb_dim"])
        self.drop_shortcut = nn.Dropout(cfg["drop_rate"])

    def forward(self, x):#1
        shortcut = x
        x = self.norm1(x)
        x = self.att(x)
        x = self.drop_shortcut(x)
        x = x + shortcut 
        shortcut = x         #3
        x = self.norm2(x)
        x = self.ff(x)
        x = self.drop_shortcut(x)
        x = x + shortcut      #4
        return x
```

# 6 Coding the GPT model

![alt text](image-8.png)

### Explorador interactivo

Para recorrer esta arquitectura por niveles está el explorador [gpt_chip/index.html](gpt_chip/index.html). Cada componente de la figura es un chip, y al hacer click se hace zoom hacia sus subcomponentes. Cada uno trae su explicación, el código y un laboratorio interactivo. Funciona sin internet, basta con abrir el archivo en el navegador.
