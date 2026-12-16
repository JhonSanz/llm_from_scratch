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


## 1 GPT BACKBONE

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

## LAYER NORMALIZATION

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
