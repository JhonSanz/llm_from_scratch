Mis apuntes de "Build a Large Language Model From Scratch" de Sebastian Raschka

# Working with text data

Las redes neuronales profundas (incluidos los LLMs) no pueden procesar texto crudo directamente, ya que el texto es categórico, no es comparable con operaciones matemáticas.  Necesitamos una manera para representar las palabras como vectores de valores continuos.

Convertir data a vector es a menudo referido como embedding. Distintos tipos de datos requieren diferentes modelos de embeddings. Un modelo de texto no servirá para convertir un video a vector.

> Embeddings es "incrustación" en español

Uno de los primeros y mas populares métodos es Word2Vec

"Word2Vec trained neural network architecture to generate word embeddings by predicting the context of a word given the target word or vice versa. The main idea behind Word2Vec is that words that appear in similar contexts tend to have similar meanings"

Esto lo representan como un gráfico de dos dimensiones donde las palabras están agrupadas por significado: nombres de aves, nombres de capitales europeas etc estan cerca 

"Word embeddings can have varying dimensions, from one to thousands. A higher dimensionality might capture more nuanced relationships but at the cost of computational efficiency" Eso es muy importante tenerlo en cuenta, y a su vez justifica la cantidad de dinero que estas empresas han gastado en GPU, se busca tener el balance entre calidad de software y la disponibilidad de hardware. Podríamos imaginar embeddings de infinitas dimensiones pero es imposible computacionalmente

# Tokenizing text

El autor propone el texto "the-verdict.txt"

```python
import urllib.request
url = ("https://raw.githubusercontent.com/rasbt/LLMs-from-scratch/main/ch02/01_main-chapter-code/the-verdict.txt")
file_path = "the-verdict.txt"
urllib.request.urlretrieve(url, file_path)

with open("the-verdict.txt", "r", encoding="utf-8") as f:
    raw_text = f.read()
print("Total number of character:", len(raw_text))
print(raw_text[:99])

>> Total number of character: 20479
>> I HAD always thought Jack Gisburn rather a cheap genius--though a good fellow enough--so it was no
```

Pueden haber distintos tipos de split y podemos llegar a esto 

```python
preprocessed = re.split(r'([,.:;?_!"()\']|--|\s)', raw_text)
preprocessed = [item.strip() for item in preprocessed if item.strip()]
print(len(preprocessed))

>> 4690

print(preprocessed[:30])

>> ['I', 'HAD', 'always', 'thought', 'Jack', 'Gisburn', 'rather', 'a',
'cheap', 'genius', '--', 'though', 'a', 'good', 'fellow', 'enough',
'--', 'so', 'it', 'was', 'no', 'great', 'surprise', 'to', 'me', 'to',
'hear', 'that', ',', 'in']
```

# Convirtiendo los tokens en token IDs

Ahora hay que convertir esos tokens en valores numéricos enteros. Lo que hacemos es construir un vocabulario, este define como mapeamos cada palabra única y caracter especial

```python
all_words = sorted(set(preprocessed))
vocab_size = len(all_words)
vocab = {token:integer for integer,token in enumerate(all_words)}
for i, item in enumerate(vocab.items()):
    print(item)
    if i >= 50:
        break

>>  ('!', 0)
    ('"', 1)
    ("'", 2)
    ...
    ('Her', 49)
    ('Hermia', 50)
```

Algo importante es que con nuestro texto pequeño no tendremos todas las palabras que existen, eso es un problema común, por lo cual se agregan marcadores especiales

```python
all_tokens = sorted(list(set(preprocessed)))
all_tokens.extend(["<|endoftext|>", "<|unk|>"])
vocab = {token:integer for integer,token in enumerate(all_tokens)}
```

como vemos en el codigo estos marcadores especiales se agregan al final, lo cual incrementa el tamaño del vocabulario. **<|unk|>** evidentemente es para palabras no encontradas, y **<|endoftext|>** es un marcador útil para identificar diferentes paginas/documentos usados para entrenar el modelo.

Y ahora con la siguiente clase podremos tomar el vocabulario para representar las palabras a numeros, y los numeros a palabras 

```python
import re

class SimpleTokenizer:
    def __init__(self, vocab):
        self.str_to_int = vocab
        self.int_to_str = { i:s for s,i in vocab.items()}

    def encode(self, text):
        preprocessed = re.split(r'([,.:;?_!"()\']|--|\s)', text)
        preprocessed = [
            item.strip() for item in preprocessed if item.strip()
        ]
        preprocessed = [
            item if item in self.str_to_int
            else "<|unk|>" for item in preprocessed
        ]

        ids = [self.str_to_int[s] for s in preprocessed]
        return ids

    def decode(self, ids):
        text = " ".join([self.int_to_str[i] for i in ids])
        text = re.sub(r'\s+([,.:;?!"()\'])', r'\1', text)
        return text
```

Probemos nuestro SimpleTokenizer así

```python
text1 = "Hello, do you like tea?"
text2 = "In the sunlit terraces of the palace."
text = " <|endoftext|> ".join((text1, text2))
print(text)

>> Hello, do you like tea? <|endoftext|> In the sunlit terraces of 
the palace.

tokenizer = SimpleTokenizer(vocab)
print(tokenizer.encode(text))

>> [1131, 5, 355, 1126, 628, 975, 10, 1130, 55, 988, 956, 984, 722, 988, 1131, 7]

print(tokenizer.decode(tokenizer.encode(text)))

>> <|unk|>, do you like tea? <|endoftext|> In the sunlit terraces of 
the <|unk|>.
```

Así pudimos encode y decode el texto, de hecho hay muchos otros tokens especiales que usan los investigadores, pero por ahora no nos importan.


# BYTE PAIR ENCODING TOKENIZER

Este es un algoritmo mucho mas sofisticado, de hecho se usó para GPT-2 y GPT-3. Implementarlo no es de nuestro interés, y para eso podemos usar `pip install tiktoken` 

```python
from importlib.metadata import version
import tiktoken

tokenizer = tiktoken.get_encoding("gpt2")
text = (
    "Hello, do you like tea? <|endoftext|> In the sunlit terraces "
     "of someunknownPlace."
)
integers = tokenizer.encode(text, allowed_special={"<|endoftext|>"})
print(integers)

>> [15496, 11, 466, 345, 588, 8887, 30, 220, 50256, 554, 262, 4252, 18250,
 8812, 2114, 286, 617, 34680, 27271, 13]

strings = tokenizer.decode(integers)
print(strings)

>> Hello, do you like tea? <|endoftext|> In the sunlit terraces of
 someunknownPlace.
```

Se usa igual que nuestro SimpleTokenizer. Podemos observar que a **<|endoftext|>** le asignó un valor bastante grande 50256, de hecho es el mas grande porque este tokenizer tiene un vocabulario de 50257 tokens.

Lo otro es que fue capaz de codificar y decodificar **someunknownPlace** aún sin tenerlo en su vocabulario. Esto porque BPE es capaz de descomponer palabras desconocidas en el vocabulario predefinido, en sub-palabras mas pequeñas hasta en caracteres individuales; permitiéndole así manejar palabras fuera del vocabulario

```
"Akwirw ier"

["Ak",   "w",   "ir",  "w",  " ",   "ier"]
[33901,   86,    343,   86,  220,    959 ] 
```

gracias a esto tanto el tokenizer como el LLM que se entrene con el podrá manejar cualquier texto, incluso si el texto tiene palabras que no conoce de su entrenamiento

# Data sampling with sliding window

El objetivo es predecir la siguiente palabra, entonces hacemos el siguiente truco

![alt text](image.png)

```python
with open("the-verdict.txt", "r", encoding="utf-8") as f:
    raw_text = f.read()

enc_text = tokenizer.encode(raw_text)
enc_sample = enc_text[50:]

context_size = 4         #1
x = enc_sample[:context_size]
y = enc_sample[1:context_size+1]
print(f"x: {x}")
print(f"y:      {y}")

>>  x: [290, 4920, 2241, 287]
    y:      [4920, 2241, 287, 257]

for i in range(1, context_size+1):
    context = enc_sample[:i]
    desired = enc_sample[i]
    print(context, "---->", desired)

>>  [290] ----> 4920
    [290, 4920] ----> 2241
    [290, 4920, 2241] ----> 287
    [290, 4920, 2241, 287] ----> 257
```

de esa manera vemos que en X van quedando las palabras input y en Y el objetivo de la predicción. Esto es muy similar a lo que hice alguna vez para intentar predecir precios de mercado, basarme en una ventana X de precios para intentar determinar el precio de mañana (BTW es una mala idea)

Todavía falta un paso para convertir los tokens que tenemos en embeddings, necesitamos implementar un data loader eficiente que itere sobre el input dataset, y retorne los inputs y los targets como tensores de pytorch.

![alt text](image-1.png)

```python
import torch
from torch.utils.data import Dataset, DataLoader


class GPTDatasetV1(Dataset):
    def __init__(self, txt, tokenizer, max_length, stride):
        self.input_ids = []
        self.target_ids = []

        token_ids = tokenizer.encode(txt)    

        for i in range(0, len(token_ids) - max_length, stride):     
            input_chunk = token_ids[i:i + max_length]
            target_chunk = token_ids[i + 1: i + max_length + 1]
            self.input_ids.append(torch.tensor(input_chunk))
            self.target_ids.append(torch.tensor(target_chunk))

    def __len__(self):    
        return len(self.input_ids)

    def __getitem__(self, idx):         
        return self.input_ids[idx], self.target_ids[idx]

def create_dataloader_v1(
    txt,
    batch_size=4,
    max_length=256,
    stride=128,
    shuffle=True,
    drop_last=True,
    num_workers=0
):
    tokenizer = tiktoken.get_encoding("gpt2")                         
    dataset = GPTDatasetV1(txt, tokenizer, max_length, stride)   
    dataloader = DataLoader(
        dataset,
        batch_size=batch_size,
        shuffle=shuffle,
        # drop_last=True drops the last batch if it is shorter than the specified batch_size to prevent loss spikes during training
        drop_last=drop_last,
        num_workers=num_workers     
    )

    return dataloader
```


Ahora veamos en pequeño ejemplo de como funcionaría, para ver los parámetros en acción

```python
with open("the-verdict.txt", "r", encoding="utf-8") as f:
    raw_text = f.read()

dataloader = create_dataloader_v1(
    raw_text,
    batch_size=1,
    max_length=4,
    stride=1,
    shuffle=False
)
data_iter = iter(dataloader) # convertimos en iterador para usar next()
first_batch = next(data_iter)
print(first_batch)

>> [tensor([[  40,  367, 2885, 1464]]), tensor([[ 367, 2885, 1464, 1807]])]
```

vemos que el tensor tiene 4 columnas, debido al parámetro `max_length=4` y para entender el `stride=1` veamos esta imagen

![alt text](image-2.png)

si `max_length = stride = 4` estamos en el caso donde prevenimos el solapamiento de las palabras.

Otro parámetro importante que menciona el libro es `batch_size` y dice textualmente

"...small batch sizes require less memory during training but lead to more noisy model updates. Just like in regular deep learning, the batch size is a tradeoff and a hyperparameter to experiment with when training LLMs."

```python
dataloader = create_dataloader_v1(
    raw_text,
    batch_size=8,
    max_length=4,
    stride=4,
    shuffle=False
)
data_iter = iter(dataloader)
inputs, targets = next(data_iter)
print("Inputs:\n", inputs)
print("\nTargets:\n", targets)

>> Inputs:
 tensor([[   40,   367,  2885,  1464],
        [ 1807,  3619,   402,   271],
        [10899,  2138,   257,  7026],
        [15632,   438,  2016,   257],
        [  922,  5891,  1576,   438],
        [  568,   340,   373,   645],
        [ 1049,  5975,   284,   502],
        [  284,  3285,   326,    11]])

Targets:
 tensor([[  367,  2885,  1464,  1807],
        [ 3619,   402,   271, 10899],
        [ 2138,   257,  7026, 15632],
        [  438,  2016,   257,   922],
        [ 5891,  1576,   438,   568],
        [  340,   373,   645,  1049],
        [ 5975,   284,   502,   284],
        [ 3285,   326,    11,   287]])
```

>
>#### Claude dice
>
>`batch_size` es la cantidad de ejemplos (filas) que se agrupan en un paquete, y en cada paso de entrenamiento el modelo recibe un paquete completo. En el último ejemplo `max_length=4` define el ancho de cada fila y `batch_size=8` define cuántas filas hay, así que `inputs` tiene forma `[8, 4]`. Como `stride=4`, cada fila empieza justo donde terminó la anterior, por eso la segunda fila arranca en `1807`, el token que seguía a `1464`.
>
>Cada llamada a `next(data_iter)` entrega el siguiente paquete de 8. Con ese paquete el modelo predice las 8 secuencias a la vez, calcula una pérdida promediada entre ellas y actualiza los pesos una sola vez. Eso explica el tradeoff que menciona el libro. Un batch pequeño usa menos memoria, pero el gradiente sale de pocos ejemplos y las actualizaciones son más ruidosas. Un batch grande da un gradiente más estable a cambio de más memoria y menos actualizaciones por época.
>
>Sobre el vocabulario, una *iteración* suele referirse a procesar un batch y una *época* (epoch) a una pasada completa por todo el dataset. Con 100 ejemplos y `batch_size=8` una época tiene 12 iteraciones y sobran 4 ejemplos. Con `drop_last=True` ese último batch incompleto se descarta.

# Creating token embeddings

El último paso para preparar el texto para el entrenamiento del LLM es **convertir los token IDs en embeddings vectors**. Como paso preliminar debemos inicializar los pesos de los embeddings con pesos aleatorios.


```python
# supongamos estas palabras fueron convertidos a esos token IDs
["fox", "jumps", "over", "dog"] 
input_ids = torch.tensor([2, 3, 5, 1])

vocab_size = 6
output_dim = 3
torch.manual_seed(123)
embedding_layer = torch.nn.Embedding(vocab_size, output_dim)
print(embedding_layer.weight)

# There is one row for each of the six possible tokens in the vocabulary, and there is one column for each of the three embedding dimensions.

>> tensor([[ 0.3374, -0.1778, -0.1690],
        [ 0.9178,  1.5810,  1.3010],
        [ 1.2753, -0.2010, -0.1606],
        [-0.4015,  0.9666, -1.1481],
        [-1.1589,  0.3255, -0.6315],
        [-2.8400, -0.7849, -1.4096]], requires_grad=True)

print(embedding_layer(torch.tensor([3])))

>> tensor([[-0.4015,  0.9666, -1.1481]], grad_fn=<EmbeddingBackward0>)
```

Esta cita es muy importante:

> If we compare the embedding vector for token ID 3 to the previous embedding matrix, we see that it is identical to the fourth row. In other words, **the embedding layer is essentially a lookup operation** that retrieves rows from the embedding layer’s weight matrix via a token ID.

Entonces esto queda de la siguiente manera, vamos a tomar los tokenIDs para referenciar los valores de la matriz, es decir, tomar el valor `3` de 

```python
["fox", "jumps", "over", "dog"] 
input_ids = torch.tensor([2, 3, 5, 1])
```

es equivalente a `jumps`, y el lookup es `tensor([[-0.4015,  0.9666, -1.1481]], grad_fn=<EmbeddingBackward0>)` como vimos previamente, por lo tanto esta imagen muestra como queda la matriz al hacer cada lookup

![alt text](image-3.png)

osea

```python
# vemos que el tokenID representa la palabra y al mismo tiempo es el lookup en la matiz
>> tensor([
        [ 1.2753, -0.2010, -0.1606], # fox   [2]
        [-0.4015,  0.9666, -1.1481], # jumps [3]
        [-2.8400, -0.7849, -1.4096], # over  [5]
        [ 0.9178,  1.5810,  1.3010]  # dog   [1]
    ], grad_fn=<EmbeddingBackward0>)
```

>
>#### Claude dice
>
>Los vectores que salen del lookup son los **token embeddings**. La matriz de arriba con fox, jumps, over y dog ya es el token embedding de esa secuencia.
>
>Conviene separar dos cosas que se parecen. `embedding_layer.weight` es la matriz de pesos, de tamaño `[vocab_size, output_dim]`, con una fila por cada token del vocabulario. Es la tabla donde se hace el lookup. En cambio `embedding_layer(input_ids)` es el resultado del lookup y contiene solo las filas de los tokens de la secuencia, en el orden en que aparecen. Eso es lo que el libro llama token embeddings.
>
>Por ahora sus valores son aleatorios. El modelo los va ajustando durante el entrenamiento porque son parámetros, y por eso aparece `requires_grad=True`. Aun así ya cuentan como token embeddings.
>
>En la práctica el lookup se hace sobre un batch completo. Con el dataloader de antes, `batch_size=8` y `max_length=4`, `inputs` tiene forma `[8, 4]`. Si `output_dim` fuera 256, el lookup daría un tensor `[8, 4, 256]`, donde cada token ID quedó reemplazado por su vector.
>
>Los embeddings posicionales absolutos salen de otra capa `Embedding` con el mismo tamaño de vector, que recibe las posiciones `0, 1, 2, 3` en lugar de token IDs. Después se suman con `input_embeddings = token_embeddings + pos_embeddings`, y así dos apariciones de la misma palabra en posiciones distintas terminan con vectores distintos.

# Encoding word positions

En principio los token embeddings son un input adecuado para un LLM. Sin embargo, los LLM en su mecanismo de atención no tienen una noción de posición u orden de los tokens dentro de una secuencia.

Como vimos anteriormente mapeamos los tokens pero nunca tuvimos una noción de orden, veamos el problema en la siguiente imagen

![alt text](image-5.png)

vemos que se hace referencia obviamente al mismo vector al tener dos veces `fox`, sin importarle donde está localizado, por lo tanto vamos a inyectar mas información

Tenemos dos categorías:

- relative positional embeddings
- absolute positional embeddings


los **absolute positional embeddings** están directamente asociados con posiciones específicas en una secuencia. Para cada posición en la secuencia del input, un embeddings unico es agregado al token's embedding para transmitir su posición exacta

Por ejemplo el primer token tendrá un embedding posicional específico, el segundo otro embeddings distinto.

![alt text](image-6.png)

los **relative positional embeddings** hace énfasis en la posición relativa o distancia entre tokens. Esto significa que el modelo aprende la relación en términos de "qué tan lejos" en lugar de "en que posición exacta", la ventaja es que el modelo puede generalizar mejor secuencias de varias longitudes, aunque no haya visto esas longitudes durante el entrenamiento.

los modelos GPT usan absolute positional, así que veremos el ejemplo de esa manera

```python
vocab_size = 50257
output_dim = 256
token_embedding_layer = torch.nn.Embedding(vocab_size, output_dim)

max_length = 4
dataloader = create_dataloader_v1(
    raw_text, batch_size=8, max_length=max_length,
   stride=max_length, shuffle=False
)
data_iter = iter(dataloader)
inputs, targets = next(data_iter)
print("Token IDs:\n", inputs)
print("\nInputs shape:\n", inputs.shape)


# As we can see, the token ID tensor is 8 × 4 dimensional, meaning that the data batch consists of eight text samples with four tokens each.
>> Token IDs:
 tensor([[   40,   367,  2885,  1464],
        [ 1807,  3619,   402,   271],
        [10899,  2138,   257,  7026],
        [15632,   438,  2016,   257],
        [  922,  5891,  1576,   438],
        [  568,   340,   373,   645],
        [ 1049,  5975,   284,   502],
        [  284,  3285,   326,    11]])

Inputs shape:
 torch.Size([8, 4]) 


token_embeddings = token_embedding_layer(inputs)
print(token_embeddings.shape)

# The 8 × 4 × 256–dimensional tensor output shows that each token ID is now embedded as a 256-dimensional vector.
>> torch.Size([8, 4, 256])
```

Con el enfoque de posición absoluta haremos este truco simple pero efectivo

```python
context_length = max_length
# The input to the pos_embeddings is usually a placeholder vector torch.arange(context_length), which contains a sequence of numbers 0, 1, ..., up to the maximum input length
pos_embedding_layer = torch.nn.Embedding(context_length, output_dim)
pos_embeddings = pos_embedding_layer(torch.arange(context_length))
print(pos_embeddings.shape)

>> torch.Size([4, 256])

input_embeddings = token_embeddings + pos_embeddings
print(input_embeddings.shape)

>> torch.Size([8,4,256])
```

>
>#### Claude dice
>
>**¿En qué momento se entrenan los pesos de la matriz?**
>
>En este capítulo la matriz solo se inicializa con valores aleatorios. El entrenamiento llega en el capítulo 5, durante el pre-entrenamiento. La capa de embeddings forma parte del modelo, igual que las capas de atención de los capítulos 3 y 4, y se entrena junto con todas ellas. En cada paso pasa lo siguiente.
>
>1. Entra un batch de token IDs, por ejemplo `inputs` de forma `[8, 4]`.
>2. La capa de embeddings hace el lookup y devuelve un tensor `[8, 4, 256]`.
>3. Se suman los embeddings posicionales y el resultado recorre el resto del modelo.
>4. El modelo predice el siguiente token en cada posición y la predicción se compara con `targets`, los mismos que armamos con el sliding window. De esa comparación sale la pérdida (loss).
>5. `loss.backward()` calcula cuánto contribuyó cada peso al error, incluidas las filas de la matriz de embeddings que se usaron en el lookup.
>6. El optimizador mueve cada peso un poco en la dirección que reduce el error, y la matriz de embeddings recibe ese ajuste como cualquier otro peso.
>
>Esto se repite millones de veces, y por eso los pesos llevan `requires_grad=True`. Así PyTorch sabe que son parámetros que debe ajustar.
>
>**¿Por qué terminan teniendo significado?**
>
>Nadie le indica al modelo que "perro" y "gato" se parecen. Ambas palabras aparecen en contextos parecidos ("el ___ duerme en el sofá"), y para predecir bien el siguiente token le conviene que sus vectores produzcan salidas parecidas. Con el entrenamiento esos vectores se van acercando. Es la misma intuición de Word2Vec del inicio de estos apuntes, aunque en GPT los embeddings se aprenden dentro de la propia tarea de predecir el siguiente token.
>
>**Solo se actualizan las filas usadas**
>
>En cada paso reciben gradiente únicamente las filas de los tokens que aparecieron en el batch.
>
>```python
>import torch
>
>torch.manual_seed(123)
>emb = torch.nn.Embedding(6, 3)
>ids = torch.tensor([2, 3, 5, 1])
>
>loss = emb(ids).sum()   # una pérdida de juguete
>loss.backward()
>print(emb.weight.grad)
>```
>
>Las filas 0 y 4 salen con gradiente cero porque esos tokens no estaban en la secuencia, así que el optimizador las deja igual en ese paso. Un token que casi nunca aparece en el texto de entrenamiento recibe pocas actualizaciones y su vector queda mal aprendido.
>
>**El lookup como multiplicación**
>
>Buscar una fila equivale a multiplicar un vector one-hot por la matriz de pesos. Para el token 3 en un vocabulario de 6, `[0, 0, 0, 1, 0, 0] @ W` devuelve justo la fila 3. Por eso la capa de embeddings se entrena igual que una capa lineal común, y el lookup es simplemente una forma más eficiente de hacer esa multiplicación.
