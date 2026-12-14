Attention is all you need

# Attention mechanism

hay varios mecanismos de atención diferentes, el texto propone estudiar 4 (que realmente es una versión incremental) con el objetivo de llegar a una implementación eficiente multi-head que se pueda enchufar en el LLM del siguiente capítulo

Para ver esto analicemos los modelos pre-LLM que no contaban con mecanismo de atención, en particular los traductores

![alt text](image.png)

vemos que para traducir correctamente esa frase de Alemán a Inglés es necesario entender el contexto y la alineación gramatical

Existen redes usadas con encoder-decoder para tratar este problema llamadas RNN. "While we don’t need to know the inner workings of these encoder–decoder RNNs, the key idea here is that the encoder part processes the entire input text into a hidden state (memory cell). The decoder then takes in this hidden state to produce the output. You can think of this hidden state as an embedding"

El problema del encoder-decoder RNN es que este no puede acceder a etapas tempranas de los estados ocultos del encoder durante la fase del decoder, es decir, confia unicamente en el estado oculto actual. Eso provoca pérdida de contexto, especialmente en oraciones complejas que abarcan largas distancias

igual no es necesario entender esas redes, es solo una forma de contextualizar el problema

# Capturing data dependencies with attention mechanism

"One major shortcoming in this approach is that the RNN must remember the entire encoded input in a single hidden state before passing it to the decoder"

Entonces se inventaron el "bahdanau attention mechanism" de tal manera que el decoder pueda acceder selectivamente a diferentes partes del input durante cada paso de decodificación  

![alt text](image-1.png)

Años después se inventaron el transformer inspirados en el "bahdanau attention mechanism" pero lo llamaron **self-attention**, el cual es un mecanismo que le permite a cada posición de la secuencia de entrada considerar la relevancia, o atender, todas las otras posiciones en la misma secuencia 

# A simple self-attention mechanism without trainable weights

implementemos una variante sencilla de self-attention, libre de cualquier peso entrenable, el objetivo es ver la generalidad e ir mejorandolo poco a poco

![alt text](image-2.png)

vemos que aqui se introduce un nuevo elemento llamado **context vector**, el objetivo del self-attention es calcular ese vector. 

"The goal of self-attention is to compute a context vector for each input element that combines information from all other input elements. In this example, we compute the context vector $z^{(2)}$. The importance or contribution of each input element for computing $z^{(2)}$ is determined by the attention weights $a_{21}$ to $a_{2T}$. When computing $z^{(2)}$, the attention weights are calculated with respect to input element $x^{(2)}$ and all other inputs."

La frase completa es `x = "Your journey starts with one step"`

cada elemento de la secuencia $x^{(i)}$ corresponde a un d-dimentional embedding vector representando un token específico.

> En self-attention nuestro objetivo es calcular los **Context vectors** $z^{(i)}$ para cada elemento $x^{(i)}$ de la secuencia de entrada 
>
> El **Context vectors** puede entenderse como un embedding vector enriquecido

Concentrémonos en el elemento de entrada $x^{(2)}$ el cual corresponde con "journey", y su correspondiente context vector $z^{(2)}$. Ese enhanced context vector $z^{(2)}$ es un embedding que contiene información acerca de $x^{(2)}$ y todos los otros input elements $x^{(1)}$ to $x^{(T)}$

"Context vectors play a crucial role in self-attention. Their purpose is to create enriched representations of each element in an input sequence (like a sentence) by incorporating information from all other elements in the sequence. This is essential in LLMs, which need to understand the relationship and relevance of words in a sentence to each other."

```python
import torch
inputs = torch.tensor(
  [[0.43, 0.15, 0.89], # Your     (x^1)
   [0.55, 0.87, 0.66], # journey  (x^2)
   [0.57, 0.85, 0.64], # starts   (x^3)
   [0.22, 0.58, 0.33], # with     (x^4)
   [0.77, 0.25, 0.10], # one      (x^5)
   [0.05, 0.80, 0.55]] # step     (x^6)
)
```

Entonces el primer paso es calcular los valores intermedios $w$ llamados **attention scores** (en la figura aparecen truncados a un decimal)

![alt text](image-3.png)

Entonces para no perdernos.... 

- el objetivo general es calcular el **context vector $z^{(2)}$**
- para eso hacemos un paso intermedio, necesitamos calcular $w$ el **attention score**
- entonces usamos el segundo elemento de entrada $x^{(2)}$ como query

para esto calculamos el producto punto entre el query $x^{(2)}$ con todos los otros input token

```python
query = inputs[1]                            #1
attn_scores_2 = torch.empty(inputs.shape[0])
for i, x_i in enumerate(inputs):
    attn_scores_2[i] = torch.dot(x_i, query)
print(attn_scores_2)

>> tensor([0.9544, 1.4950, 1.4754, 0.8434, 0.7070, 1.0865])
```

"Beyond viewing the dot product operation as a mathematical tool that combines two vectors to yield a scalar value, the dot product is a measure of similarity because it quantifies how closely two vectors are aligned: a higher dot product indicates a greater degree of alignment or similarity between the vectors. In the context of self-attention mechanisms, the dot product determines the extent to which each element in a focuses on, or “attends to,” any other element: **the higher the dot product, the higher the similarity and attention score between two elements.**"

> Si bien es mas o menos verdad lo de la cita, hay que tener en cuenta en este momento que dos vectores muy distintos pueden acabar teniendo un producto punto mas grande aunque no sean para nada "similares", porque la magnitud juega un papel crucial. Se que mas adelante se puntualiza esa información, por ahora estamos ante un escenario simplificado


En el siguiente paso se normaliza lo que acabamos de calcular, con el objetivo de que los attention weights sumen hasta 1, según el libro ayuda a la estabilidad del entrenamiento


![alt text](image-4.png)

```python
attn_weights_2_tmp = attn_scores_2 / attn_scores_2.sum()
print("Attention weights:", attn_weights_2_tmp)
print("Sum:", attn_weights_2_tmp.sum())

>> Attention weights: tensor([0.1455, 0.2278, 0.2249, 0.1285, 0.1077, 0.1656])
Sum: tensor(1.0000)

# de hecho el autor recomienda usar la **función softmax** para la normalización

def softmax_naive(x):
    return torch.exp(x) / torch.exp(x).sum(dim=0)

attn_weights_2_naive = softmax_naive(attn_scores_2)
print("Attention weights:", attn_weights_2_naive)
print("Sum:", attn_weights_2_naive.sum())

>> Attention weights: tensor([0.1385, 0.2379, 0.2333, 0.1240, 0.1082, 0.1581])
Sum: tensor(1.)

# siempre mejor usar la implementación de pytorch
attn_weights_2 = torch.softmax(attn_scores_2, dim=0)
print("Attention weights:", attn_weights_2)
print("Sum:", attn_weights_2.sum())

>> Attention weights: tensor([0.1385, 0.2379, 0.2333, 0.1240, 0.1082, 0.1581])
Sum: tensor(1.)
```

El softmax asegura siempre un resultado positivo, también hace interpretable como probabilidad o importancia relativa: cuando hay mayor peso indica mayor importancia

Perfecto ahora ya podemos calcular el context vector $z^{(2)}$ multiplicando los **embedded input tokens** $x^{(i)}$ con los correspondientes **attention weights** y después sumando los vectores resultantes 

```python
query = inputs[1]         #1
context_vec_2 = torch.zeros(query.shape)
for i,x_i in enumerate(inputs):
    context_vec_2 += attn_weights_2[i]*x_i
print(context_vec_2)
```

![alt text](image-5.png)

```python
>> tensor([0.4419, 0.6515, 0.5683])
```

### Cómo se multiplican los attention weights con los inputs

Cada attention weight es un solo número (un escalar) y cada input $x^{(i)}$ es un vector de 3 dimensiones. Entonces en cada vuelta del ciclo se multiplica el escalar $a_{2i}$ por cada componente del vector $x^{(i)}$. El resultado es un vector del mismo tamaño que $x^{(i)}$ pero "escalado" según qué tanta atención le pone el query a ese token.

Después se suman los 6 vectores escalados, componente por componente, y eso da el context vector:

$$z^{(2)} = \sum_{i=1}^{T} a_{2i} \, x^{(i)} = a_{21}x^{(1)} + a_{22}x^{(2)} + \dots + a_{26}x^{(6)}$$

En otras palabras $z^{(2)}$ es un promedio ponderado de todos los embeddings de la frase. Como los pesos suman 1, el resultado queda en la misma escala que los inputs. Los tokens con más peso (en este caso "journey" y "starts") jalan más el resultado hacia ellos, y los de menos peso ("one", "with") aportan poco.

Lo mismo se puede escribir sin el ciclo como una multiplicación de matrices. El vector de pesos tiene forma `(6,)` y `inputs` tiene forma `(6, 3)`, así que el resultado tiene forma `(3,)`:

```python
context_vec_2 = attn_weights_2 @ inputs
```

> **Ejemplo con los números de la frase**
>
> Los pesos que calculamos con softmax para el query "journey" son:
>
> | token   | $a_{2i}$ | $x^{(i)}$          | $a_{2i} \cdot x^{(i)}$       |
> |---------|----------|--------------------|------------------------------|
> | Your    | 0.1385   | [0.43, 0.15, 0.89] | [0.0596, 0.0208, 0.1233]     |
> | journey | 0.2379   | [0.55, 0.87, 0.66] | [0.1308, 0.2070, 0.1570]     |
> | starts  | 0.2333   | [0.57, 0.85, 0.64] | [0.1330, 0.1983, 0.1493]     |
> | with    | 0.1240   | [0.22, 0.58, 0.33] | [0.0273, 0.0719, 0.0409]     |
> | one     | 0.1082   | [0.77, 0.25, 0.10] | [0.0833, 0.0270, 0.0108]     |
> | step    | 0.1581   | [0.05, 0.80, 0.55] | [0.0079, 0.1265, 0.0870]     |
>
> Por ejemplo para la primera fila se hace $0.1385 \cdot 0.43 = 0.0596$, $0.1385 \cdot 0.15 = 0.0208$ y $0.1385 \cdot 0.89 = 0.1233$.
>
> Luego se suman los vectores de la última columna, componente por componente:
>
> - primera componente: $0.0596 + 0.1308 + 0.1330 + 0.0273 + 0.0833 + 0.0079 = 0.4419$
> - segunda componente: $0.0208 + 0.2070 + 0.1983 + 0.0719 + 0.0270 + 0.1265 = 0.6515$
> - tercera componente: $0.1233 + 0.1570 + 0.1493 + 0.0409 + 0.0108 + 0.0870 = 0.5683$
>
> Así que $z^{(2)} = [0.4419, 0.6515, 0.5683]$, que coincide con lo que imprime el código.
>
> Si lo comparamos con el embedding original de "journey" $x^{(2)} = [0.55, 0.87, 0.66]$, vemos que el context vector se parece bastante porque "journey" y "starts" son los que más pesan. Pero también quedó un poco movido hacia los demás tokens de la frase, y esa es justamente la información de contexto que se le agrega.


con esto ya calculamos el **context vector $z^{(2)}$**, pero nos conviene generalizar para calcular todos al mismo tiempo, para eso recordemos que los inputs son una matriz y podemos hacer 

```python
attn_scores = inputs @ inputs.T
print(attn_scores)

>> tensor([[0.9995, 0.9544, 0.9422, 0.4753, 0.4576, 0.6310],
        [0.9544, 1.4950, 1.4754, 0.8434, 0.7070, 1.0865],
        [0.9422, 1.4754, 1.4570, 0.8296, 0.7154, 1.0605],
        [0.4753, 0.8434, 0.8296, 0.4937, 0.3474, 0.6565],
        [0.4576, 0.7070, 0.7154, 0.3474, 0.6654, 0.2935],
        [0.6310, 1.0865, 1.0605, 0.6565, 0.2935, 0.9450]])


# y luego le pasamos la softmax

attn_weights = torch.softmax(attn_scores, dim=-1)
print(attn_weights)

>> tensor([[0.2098, 0.2006, 0.1981, 0.1242, 0.1220, 0.1452],
        [0.1385, 0.2379, 0.2333, 0.1240, 0.1082, 0.1581],
        [0.1390, 0.2369, 0.2326, 0.1242, 0.1108, 0.1565],
        [0.1435, 0.2074, 0.2046, 0.1462, 0.1263, 0.1720],
        [0.1526, 0.1958, 0.1975, 0.1367, 0.1879, 0.1295],
        [0.1385, 0.2184, 0.2128, 0.1420, 0.0988, 0.1896]])

# verificamos que cada fila suma 1
row_2_sum = sum([0.1385, 0.2379, 0.2333, 0.1240, 0.1082, 0.1581])
print("Row 2 sum:", row_2_sum)
print("All row sums:", attn_weights.sum(dim=-1))

>> Row 2 sum: 1.0
All row sums: tensor([1.0000, 1.0000, 1.0000, 1.0000, 1.0000, 1.0000])

# y luego calculamos todos los context vectors
all_context_vecs = attn_weights @ inputs
print(all_context_vecs)

>> tensor([[0.4421, 0.5931, 0.5790],
        [0.4419, 0.6515, 0.5683],
        [0.4431, 0.6496, 0.5671],
        [0.4304, 0.6298, 0.5510],
        [0.4671, 0.5910, 0.5266],
        [0.4177, 0.6503, 0.5645]])
```

# Self-attention with trainable weights

Este es el usado en la arquitectura del transformer original, GPT, y otros LLMs populares. Este mecanismo es también llamado **scaled dot-product attention**

Como habíamos comentado vamos "de menos a mas" entonces nos apoyaremos en conceptos que ya vimos: queremos calcular **context vectors** como sumas ponderadas sobre los input vectors, específicos para una entrada determinada

Para eso vamos a introducir tres matrices entrenables $W_q$, $W_k$ y $W_v$, estas se usan para proyectar los embedded input tokens $x^{(i)}$ en **query, key y value vectors**

![alt text](image-6.png)

### Por qué tres matrices, la analogía del diccionario

El artículo original ("Attention is all you need") toma la idea de una base de datos o un diccionario

- **Query**. Lo que pregunto.
- **Key**. La etiqueta con la que se compara mi pregunta.
- **Value**. Lo que me devuelven si hay coincidencia.

En un diccionario de Python `d["journey"]` compara la query con cada key y devuelve el value de la que coincide exactamente. La atención hace lo mismo pero "suave", compara la query con todas las keys y en lugar de devolver un solo value devuelve una mezcla de todos, ponderada por qué tanto coincide cada uno. Como son tres papeles distintos hay tres matrices

```python
d = {"Your": v1, "journey": v2, "starts": v3, "with": v4, "one": v5, "step": v6}
d["journey"]                              # coincidencia exacta -> devuelve v2

context_vec_2 = attn_weights_2 @ values   # coincidencia suave -> 0.15·v1 + 0.23·v2 + ... + 0.18·v6
```

### Cómo se conecta con la versión simplificada

En la versión simplificada cada embedding $x^{(i)}$ ya cumplía tres papeles a la vez, aunque no les pusimos nombre. Si miramos el código que usamos para calcular $z^{(2)}$

```python
query = inputs[1]                                  # x^(2) hace de query
attn_scores_2[i] = torch.dot(x_i, query)           # x^(i) hace de key
context_vec_2 += attn_weights_2[i] * x_i           # x^(i) hace de value
```

1. **Query**. Es $x^{(2)}$, el token que pregunta a quién le debe prestar atención.
2. **Key**. Es cada $x^{(i)}$ dentro del producto punto, el vector contra el que se compara la pregunta.
3. **Value**. Es cada $x^{(i)}$ en la suma ponderada, el contenido que termina mezclado en el context vector.

En los tres casos se usaba el mismo vector, el embedding original. La versión con pesos entrenables separa esos papeles proyectando cada embedding con una matriz distinta antes de hacer los mismos pasos de siempre

| paso | simplificada | con pesos entrenables |
|---|---|---|
| query | $x^{(2)}$ | $q^{(2)} = x^{(2)} W_q$ |
| keys | $x^{(i)}$ | $k^{(i)} = x^{(i)} W_k$ |
| values | $x^{(i)}$ | $v^{(i)} = x^{(i)} W_v$ |
| attention scores | $\omega_{2i} = x^{(2)} \cdot x^{(i)}$ | $\omega_{2i} = q^{(2)} \cdot k^{(i)}$ |
| attention weights | softmax($\omega_2$) | softmax($\omega_2 / \sqrt{d_k}$) |
| context vector | $z^{(2)} = \sum a_{2i}\, x^{(i)}$ | $z^{(2)} = \sum a_{2i}\, v^{(i)}$ |

La receta sigue siendo producto punto, después softmax y después suma ponderada. Si $W_q$, $W_k$ y $W_v$ fueran la matriz identidad (eso solo se puede con `d_out = 3`, porque una matriz de 3×2 no puede ser la identidad) y quitáramos el $\sqrt{d_k}$ volveríamos exactamente a la versión simplificada.

La ventaja de separarlos es que ahora hay algo que aprender. En la versión simplificada la atención quedaba fija por los embeddings. Con las matrices el modelo aprende tres cosas por separado

- $W_q$ define qué busca cada token. Por ejemplo "journey" podría aprender a buscar su verbo.
- $W_k$ define cómo se presenta cada token para que lo encuentren. "starts" podría anunciarse como verbo.
- $W_v$ define qué información entrega un token cuando alguien lo atiende, que puede ser distinta de la que usa para que lo encuentren.

### Por qué las matrices son de 3×2

Cada $W$ tiene forma `[d_in, d_out]`, y cada dimensión sale de algo distinto.

**Las 3 filas las impone el embedding.** Cada embedding tiene 3 números (`d_in = 3`). Para multiplicar `x @ W` las columnas de $x$ tienen que coincidir con las filas de $W$ (las dimensiones de adentro)

```
x⁽²⁾   @   W_q    =   q⁽²⁾
[1×3]     [3×2]      [1×2]
   └──3──┘
```

Este número no se elige. Si los embeddings fueran de 768, $W$ tendría 768 filas.

**Las 2 columnas son una elección de diseño** (`d_out = 2`). Cada columna de $W$ produce un número del resultado, la primera columna de $W_q$ da $q_1 = 0.4306$ y la segunda da $q_2 = 1.4551$. El libro usa 2 para que haya pocos números y se puedan seguir a mano. En GPT `d_in` y `d_out` suelen ser iguales (por ejemplo 768 → 768). Que aquí sean distintos muestra que $W$ puede cambiar el tamaño del vector.

Hay dos consecuencias que conviene tener presentes

- $W_q$ y $W_k$ tienen que compartir `d_out`, porque después se hace el producto punto $q \cdot k$ y los dos vectores deben ser del mismo tamaño. $W_v$ podría usar otro tamaño, aunque en la práctica se usa el mismo.
- El context vector queda con el tamaño de los values. Por eso aquí $z^{(2)} = [0.3061, 0.8210]$ tiene 2 números, mientras que en la versión simplificada era $[0.4419, 0.6515, 0.5683]$, de 3, porque ahí se promediaban los embeddings originales.

---

Es importante recordar que **estamos haciendo todo nuestro análisis "parados" en** $x^{(2)}$, entonces igual que antes se hace el producto punto con los otros vectores para obtener $\omega_{2i}$, solo que aquí se hizo el paso intermedio de obtener $q, k, v$

![alt text](image-7.png)

Y finalmente normalizamos igual que antes, solo que ahora antes del softmax dividimos los scores por $\sqrt{d_k}$ (la dimensión de las keys, aquí $\sqrt{2} \approx 1.414$)

![alt text](image-8.png)

De ahí viene el nombre **scaled** dot-product attention. Esto conecta con lo que decía arriba de la magnitud en el producto punto. Entre más dimensiones tengan $q$ y $k$ más términos se suman, y los scores salen más grandes. Con scores muy grandes el softmax le da casi todo el peso a un solo token (se satura) y los gradientes se vuelven diminutos, lo que frena el entrenamiento. Dividir por $\sqrt{d_k}$ mantiene los scores en un rango razonable sin importar el tamaño de los vectores

podemos igual que antes compactar las operaciones usando matrices

```python
# Objetivo: calcular SOLO el context vector z^(2) (el de "journey")

x_2 = inputs[1]          # embedding de "journey" (2do token), forma [3]
d_in = inputs.shape[1]   # dimensión de cada embedding de entrada = 3
d_out = 2                # dimensión a la que proyectamos q, k, v = 2

# Matrices de pesos W_q, W_k, W_v, cada una de forma [d_in, d_out] = [3, 2]
# Se inicializan al azar; en un modelo real se aprenden en el entrenamiento.
# requires_grad=False solo porque aquí no vamos a entrenar.
torch.manual_seed(123)
W_query = torch.nn.Parameter(torch.rand(d_in, d_out), requires_grad=False)
W_key   = torch.nn.Parameter(torch.rand(d_in, d_out), requires_grad=False)
W_value = torch.nn.Parameter(torch.rand(d_in, d_out), requires_grad=False)

# Proyectamos "journey" en sus tres papeles. [3] @ [3, 2] -> [2]
query_2 = x_2 @ W_query  # q^(2): lo que "journey" busca en los demás tokens
key_2 = x_2 @ W_key      # k^(2): no se usa más adelante, es la fila 1 de keys
value_2 = x_2 @ W_value  # v^(2): no se usa más adelante, es la fila 1 de values
print(query_2)

>> tensor([0.4306, 1.4551])

# Keys y values de TODOS los tokens, porque q^(2) se compara contra
# cada key y z^(2) mezcla los values de todos. [6, 3] @ [3, 2] -> [6, 2]
keys = inputs @ W_key       # fila i = k^(i)
values = inputs @ W_value   # fila i = v^(i)
print("keys.shape:", keys.shape)
print("values.shape:", values.shape)

>> keys.shape: torch.Size([6, 2])
>> values.shape: torch.Size([6, 2])

# Ejemplo de UN solo attention score: ω_22 = q^(2) · k^(2)
keys_2 = keys[1]                      # key de "journey"
attn_score_22 = query_2.dot(keys_2)   # producto punto -> escalar
print(attn_score_22)

> tensor(1.8524)

# Los 6 scores de una vez: ω_21 ... ω_26
# [2] @ [2, 6] -> [6]; cada posición es q^(2) · k^(i)
attn_scores_2 = query_2 @ keys.T
print(attn_scores_2)   # el 2do valor es el mismo 1.8524 de arriba

> tensor([1.2705, 1.8524, 1.8111, 1.0795, 0.5577, 1.5440])

# Scores -> attention weights a_21 ... a_26
d_k = keys.shape[-1]   # dimensión de las keys = 2
# Se divide por sqrt(d_k) para que los scores no sean muy grandes
# (si lo fueran, softmax se satura y los gradientes se vuelven diminutos).
# softmax hace que los pesos sean positivos y sumen 1.
attn_weights_2 = torch.softmax(attn_scores_2 / d_k**0.5, dim=-1)
print(attn_weights_2)

> tensor([0.1500, 0.2264, 0.2199, 0.1311, 0.0906, 0.1820])

# Context vector: promedio ponderado de los values
# z^(2) = a_21 v^(1) + a_22 v^(2) + ... + a_26 v^(6)
# [6] @ [6, 2] -> [2]
context_vec_2 = attn_weights_2 @ values
print(context_vec_2)

> tensor([0.3061, 0.8210]) 
```

![alt text](image-9.png)

Similar to when we computed the context vector as a weighted sum over the input vectors, we now compute the context vector as a weighted sum over the value vectors. Here, the attention weights serve as a weighting factor that weighs the respective importance of each value vector. Also as before, we can use matrix multiplication to obtain the output in one step:

igual que en la versión simplificada podemos calcular todos los context vectors al mismo tiempo, solo hay que usar las queries de todos los tokens en lugar de solo `query_2`

```python
queries = inputs @ W_query               # [6, 3] @ [3, 2] -> [6, 2]
attn_scores = queries @ keys.T           # [6, 2] @ [2, 6] -> [6, 6]
attn_weights = torch.softmax(attn_scores / d_k**0.5, dim=-1)   # softmax por fila
context_vecs = attn_weights @ values     # [6, 6] @ [6, 2] -> [6, 2]

print(context_vecs.shape)
print(context_vecs[1])   # la fila de "journey"

>> torch.Size([6, 2])
>> tensor([0.3061, 0.8210])
```

la fila $i$ de `attn_scores` tiene los scores del token $i$ contra todos los demás, y la fila 2 es exactamente el `attn_scores_2` que calculamos arriba. Por eso la fila 2 de `context_vecs` es $z^{(2)}$

### Qué cambia con el entrenamiento

Durante el entrenamiento se ajustan las tres matrices a la vez

- $W_q$ y $W_k$ cambian los attention weights, es decir, a quién atiende "journey".
- $W_v$ cambia qué información entrega cada token cuando lo atienden.

En el gráfico de los values eso significa que se mueven dos cosas. Cambian los pesos que deciden dónde cae $z^{(2)}$ entre los puntos, y también se mueven los propios puntos $v^{(i)}$.

El resultado es que $z^{(2)}$ es una versión de "journey" enriquecida con su contexto. En otra frase, como "the journey was cancelled", la misma palabra tendría otro context vector porque los tokens a su alrededor son distintos. El embedding de entrada de "journey" es siempre el mismo, y el context vector cambia según la frase.

Ojo con algo: el modelo se entrena para predecir la siguiente palabra, entonces las matrices se ajustan para que los context vectors sirvan para eso. La atención termina yendo a los tokens que son **relevantes** para entender "journey" en la frase, que no tienen por qué ser palabras de significado parecido. "Your" dice de quién es el viaje y "starts" dice qué le pasa, y ninguna de las dos es sinónimo de "journey"

> En este ejemplo los pesos salen de `torch.rand`, así que todavía no significan nada. Que "journey" (0.23) y "starts" (0.22) tengan más peso es casualidad, pasa porque sus embeddings son casi iguales


# Hiding future words with causal attention

Para muchas tareas de LLM querrás que el mecanismo de self-attention considere solo los tokens previos a la posicion actual en la secuencia, para predecir el siguiente token en la secuencia, como es el caso del lenguaje humano. Esto es también conocido como **masked attention** 
### Cuándo conviene la máscara y cuándo no

La pregunta natural es en qué caso sirve la matriz completa sin máscara. La respuesta depende de si el modelo tiene que **generar** texto o **entender** un texto que ya existe

**Por qué existe la máscara.** GPT se entrena para predecir el siguiente token y en el entrenamiento todas las posiciones se predicen en paralelo. Con "Your journey starts" la posición de "journey" tiene que predecir "starts", si la atención pudiera ver "starts" el modelo haría trampa y copiaría la respuesta. Además cuando el modelo genera texto las palabras futuras todavía no existen, entonces tiene que entrenarse sin verlas

**Cuándo no hace falta.** Si el texto completo ya está disponible y no hay que generar nada, ver todo es una ventaja porque el significado de una palabra muchas veces depende de lo que viene después

> "Fui al **banco** a sentarme junto al río"
>
> Con atención causal el context vector de "banco" solo conoce "Fui al" y no puede saber si es un banco de dinero o uno para sentarse. Con atención completa "banco" atiende también a "sentarme" y "río" y se resuelve la ambigüedad

Esa es la idea de los **modelos encoder** como BERT (2018), que usan la atención de la sección anterior sin máscara. Se entrenan con otra tarea llamada *masked language modeling*, que consiste en tapar palabras al azar y adivinarlas usando el contexto de ambos lados (como llenar espacios en blanco). Ahí no hay trampa posible porque la palabra tapada no está en la entrada

Algunos casos donde se usa atención completa

- **Clasificación de texto**. Decidir si una reseña es positiva o negativa, o si un correo es spam.
- **Extracción de entidades**. Marcar qué palabras son nombres, fechas o lugares.
- **Embeddings para búsqueda y RAG**. Convertir un documento en un vector para encontrar textos parecidos, los modelos de embeddings suelen ser encoders bidireccionales.
- **Traducción en el transformer original**. El *encoder* lee la frase de origen completa sin máscara y el *decoder* genera la traducción con máscara causal, las dos versiones conviven en el mismo modelo.
- **Fuera del texto**. En los Vision Transformers los parches de una imagen se atienden todos entre sí porque una imagen no tiene "antes" y "después". El encoder de audio de Whisper también ve todo el audio.

| ¿qué hace el modelo? | atención | ejemplo |
|---|---|---|
| genera texto token por token | causal (con máscara) | GPT, el modelo de este libro |
| entiende un texto que ya existe | completa (sin máscara) | BERT, modelos de embeddings |
| entiende una entrada y genera una salida | completa en la entrada, causal en la salida | transformer original, T5 |

Los LLMs actuales (GPT, Claude, Llama) son solo decoder con máscara causal porque su tarea principal es generar. La máscara les cuesta algo de comprensión en las primeras palabras, pero al generar el token nuevo sí ve todo lo anterior, entonces cuando importa entender una frase completa el modelo ya la tiene toda atrás

![alt text](image-10.png)

![alt text](image-11.png)

como se ve en la imagen la idea es generar una máscara con $1$ sobre y debajo de la gran diagonal y el resto en ceros, luego se hace una multiplicación elemento a elemento (también se llama producto de Hadamard) 

```python
masked_simple = attn_weights*mask_simple
print(masked_simple)

>> 
tensor([[0.1921, 0.0000, 0.0000, 0.0000, 0.0000, 0.0000],
        [0.2041, 0.1659, 0.0000, 0.0000, 0.0000, 0.0000],
        [0.2036, 0.1659, 0.1662, 0.0000, 0.0000, 0.0000],
        [0.1869, 0.1667, 0.1668, 0.1571, 0.0000, 0.0000],
        [0.1830, 0.1669, 0.1670, 0.1588, 0.1658, 0.0000],
        [0.1935, 0.1663, 0.1666, 0.1542, 0.1666, 0.1529]],
       grad_fn=<MulBackward0>)


# The third step is to renormalize the attention weights to sum up to 1 again in each row. We can achieve this by dividing each element in each row by the sum in each row:

row_sums = masked_simple.sum(dim=-1, keepdim=True)
masked_simple_norm = masked_simple / row_sums
print(masked_simple_norm)

>>
tensor([[1.0000, 0.0000, 0.0000, 0.0000, 0.0000, 0.0000],
        [0.5517, 0.4483, 0.0000, 0.0000, 0.0000, 0.0000],
        [0.3800, 0.3097, 0.3103, 0.0000, 0.0000, 0.0000],
        [0.2758, 0.2460, 0.2462, 0.2319, 0.0000, 0.0000],
        [0.2175, 0.1983, 0.1984, 0.1888, 0.1971, 0.0000],
        [0.1935, 0.1663, 0.1666, 0.1542, 0.1666, 0.1529]],
       grad_fn=<DivBackward0>)
```

![alt text](image-12.png)

un buen truco para ahorranos todo esto es cambiar los $0$ por $-\infty$ de esa manera la función softmax lo hará cero por la exponencial que está en la función

# Masking additional attention weights with dropout

dropout en deep learning es una técnica donde unidades de capas ocultas seleccionadas aleatoriamente son ignoradas durante el entrenamiento. este método ayuda a prevenir el overfitting 

![alt text](image-13.png)

dropout in the attention mechanism is typically applied at two specific times: after calculating the attention weights or after applying the attention weights to the value vectors. Here we will apply the dropout mask after computing the attention weights

When applying dropout to an attention weight matrix with a rate of 50%, half of the elements in the matrix are randomly set to zero. To compensate for the reduction in active elements, the values of the remaining elements in the matrix are scaled up by a factor of 1/0.5 = 2. This scaling is crucial to maintain the overall balance of the attention weights, ensuring that the average influence of the attention mechanism remains consistent during both the training and inference phases.

# Extending single-head attention to multi-head attention

In practical terms, implementing multi-head attention involves creating multiple instances of the self-attention mechanism (see figure 3.18), each with its own weights, and then combining their outputs

![alt text](image-14.png)

![alt text](image-15.png)


Cada head produce su propia matriz de context vectors $Z_i$ de forma `[num_tokens, d_out]`. Al final se concatenan por columnas con `torch.cat([head(x) for head in self.heads], dim=-1)`. Cada fila sigue siendo un token y el resultado queda de forma `[num_tokens, d_out * num_heads]`. En la figura, el 5.º token recibe $[-0.7, -0.1]$ de $Z_1$ y $[0.7, 0.4]$ de $Z_2$, y en $Z$ queda $[-0.7, -0.1, 0.7, 0.4]$.

La máscara causal es la misma en todas las heads porque es fija y siempre tapa los tokens futuros. La máscara de dropout se sortea al azar en cada head y en cada paso de entrenamiento, así que cada head apaga posiciones diferentes. Con `model.eval()` el dropout se desactiva.

Las heads se diferencian sobre todo porque cada una arranca con sus propias $W_q$, $W_k$, $W_v$ inicializadas al azar. Se entrenan todas juntas con una sola loss y el gradiente llega a cada una a través de la concatenación. Como colaboran para bajar la misma loss, terminan fijándose en relaciones distintas entre los tokens. El dropout ayuda a que la red sea más robusta y evita el overfitting, pero muchos LLMs modernos se entrenan sin dropout y sus heads igual se especializan.


Ahora una mejora 

![alt text](image-16.png)


el autor se ahorra el paso simplemente calculando la matriz Q de dimensión 4 y luego le hace un split, maravillosa jugada. Otros trucos deben hacerse pero se verá con mas detalle en el código

### Claude dice: el truco del split de pesos

En el `MultiHeadAttentionWrapper` cada head tiene sus propias matrices y se calcula por separado, una tras otra. La clase `MultiHeadAttention` del libro llega al mismo resultado con una sola matriz grande por cada papel ($W_q$, $W_k$, $W_v$) y luego la parte en trozos, uno por head.

La idea se entiende pensando en las columnas. Si tenemos 2 heads y cada una usa `head_dim = 2`, apilar sus dos matrices $W_{q1}$ y $W_{q2}$ de forma `[d_in, 2]` una al lado de la otra da una sola matriz $W_q$ de forma `[d_in, 4]`. Multiplicar `x @ W_q` da exactamente lo mismo que calcular `x @ W_q1` y `x @ W_q2` y concatenar los resultados. Las primeras 2 columnas son las queries de la head 1 y las últimas 2 son las de la head 2. Por eso basta con una multiplicación grande y luego reacomodar el tensor.

El reacomodo se hace con `view` y `transpose`. Con `b` el tamaño del batch y `T` el número de tokens, las formas van así:

```python
d_out = num_heads * head_dim          # por eso d_out debe ser divisible por num_heads

queries = self.W_query(x)             # [b, T, d_out]
queries = queries.view(b, T, num_heads, head_dim)   # partimos las columnas en heads
queries = queries.transpose(1, 2)     # [b, num_heads, T, head_dim]
# lo mismo para keys y values

attn_scores = queries @ keys.transpose(2, 3)   # [b, num_heads, T, T]
# máscara causal, softmax con escala y dropout, igual que antes

context = attn_weights @ values       # [b, num_heads, T, head_dim]
context = context.transpose(1, 2)     # [b, T, num_heads, head_dim]
context = context.contiguous().view(b, T, d_out)   # equivale a concatenar las heads
context = self.out_proj(context)      # [b, T, d_out]
```

El `transpose(1, 2)` pone la dimensión de las heads justo después del batch. Así PyTorch trata cada head como una matriz independiente y la multiplicación `queries @ keys.transpose(2, 3)` calcula los attention scores de todas las heads a la vez. Ninguna head ve los números de otra, igual que en el wrapper.

Al final se deshace el camino. Se vuelve a `[b, T, num_heads, head_dim]` y el `view` junta las dos últimas dimensiones en `d_out`, que es lo mismo que el `torch.cat(..., dim=-1)` del wrapper. El `contiguous()` hace falta porque después de un `transpose` los datos no quedan ordenados en memoria como `view` necesita.

Hay dos diferencias con el wrapper. La primera es que aquí `d_out` es la dimensión total, así que cada head trabaja con `d_out / num_heads` dimensiones y el tamaño de la salida no crece al agregar heads. La segunda es la capa `out_proj`, que mezcla la información de las heads después de juntarlas.

La ventaja del split es la velocidad. En lugar de `num_heads` multiplicaciones pequeñas hechas una tras otra, se hacen tres multiplicaciones grandes para Q, K y V y una operación en lote para la atención. Las GPUs rinden mucho mejor con pocas operaciones grandes que con muchas pequeñas.
