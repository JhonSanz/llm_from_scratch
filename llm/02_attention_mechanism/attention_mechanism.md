Attention is all you neeeed

# Attention mechanism

hay varios mecanismos de atención diferentes, el texto propone estudiar 4 (que realmente es una versión incremental) con el objetivo de llegar a una implementación eficiente multi-head que se pueda enchufar en el LLM del siguiente capítulo

Para ver esto analicemos los modelos pre-LLM que no contaban con mecanismo de atención, en particular los traductores

![alt text](image.png)

vemos que para traducir corretamente esa frase de Alemán a Inglés es necesario entender el contexto y la alineación gramatical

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

La frase completa es `x = "You journey starts with one step"`

cada elemento de la secuencia $x^{(T)}$ corresponde a un d-dimentional embedding vector representando un token específico.

> En self-attention nuestro objetivo es calcular los **Context vectors** $z^i$ para cada elemento $x^T$ de la secuencia de entrada 
>
> El **Context vectors** puede entenderse como un embedding vector enriquecido

Concentrémonos en el elmento de entrada $x^{(2)}$ el cual corresponde con "journey", y su correspondiente context vector $z^{(2)}$. Ese enhanced context vector $z^{(2)}$ es un embedding que contiene información acerca de $x^{(2)}$ y todos los otros input elements $x^{(1)}$ to $x^{(T)}$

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

Perfecto ahora ya podemos calcular el context vector $z^{(2)}$ multiplicando los **embedded input tokes** $x^{(i)}$ con los correspondientes **attention weights** y después sumando los vectores resultantes 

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

La receta sigue siendo producto punto, después softmax y después suma ponderada. Si $W_q$, $W_k$ y $W_v$ fueran la matriz identidad (y quitáramos el $\sqrt{d_k}$) volveríamos exactamente a la versión simplificada.

La ventaja de separarlos es que ahora hay algo que aprender. En la versión simplificada la atención quedaba fija por los embeddings. Con las matrices el modelo aprende tres cosas por separado

- $W_q$ define qué busca cada token. Por ejemplo "journey" podría aprender a buscar su verbo.
- $W_k$ define cómo se presenta cada token para que lo encuentren. "starts" podría anunciarse como verbo.
- $W_v$ define qué información entrega un token cuando alguien lo atiende, que puede ser distinta de la que usa para que lo encuentren.

---

Es importante recordar que **estamos haciendo todo nuestro análisis "parados" en** $x^{(2)}$, entocnes igual que antes se hace el producto punto con los otros vectores para obtener $w_{2i}$  solo que aquí se hizo el paso intermedio de obtener $q, k, v$

![alt text](image-7.png)

Y finalmente normalizamos igual que antes

![alt text](image-8.png)

podemos igual que antes compactar las operaciones usando matrices

```python
x_2 = inputs[1] #1
d_in = inputs.shape[1] #2
d_out = 2 #3

# temrinar de poner el codigo ....
```

> copiar la figura 3.17

Similar to when we computed the context vector as a weighted sum over the input vectors, we now compute the context vector as a weighted sum over the value vectors. Here, the attention weights serve as a weighting factor that weighs the respective importance of each value vector. Also as before, we can use matrix multiplication to obtain the output in one step:

> ver la figura 3.18 y la explicacion 

> despues el autor continua con la explicacion del codigo en una seccion entera, solo copiar en resultado final y una breve explicacion

# Hidding future words with casual attentio



