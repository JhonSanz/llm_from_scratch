Mis apuntes de "Build a Large Language Model From Scratch  by Sebastian Raschka"

# Working with text data

Las redes neuronales profundas (incluidos los LLMs) no pueden procesar texto crudo directamente, ya que el texto es categórico, no es comparable con operaciones matemáticas.  Necesitamos una manera para representar las palabras como vectores de valores continuos.

Convertir data a vector es a menudo referido como embedding. Distintos tipos de datos requieren diferentes modelos de embeddings. Un modelo de texto no servirá para convertir un video a vector.

> Embeddings es "incrustación" en español

Uno de los primeros y mas populares métodos es Word2Vec

"Word2Vec trained neural network architecture to generate word embeddings by predicting the context of a word given the target word or vice versa. The main idea behind Word2Vec is that words that appear in similar contexts tend to have similar meanings"

Esto lo representan como un gráfico de dos dimensiones donde las palabras están agrupadas por significado: nombres de aves, nombres de capitales europeas etc estan cerca 

"Word embeddings can have varying dimensions, from one to thousands. A higher dimensionality might capture more nuanced relationships but at the cost of computational efficiency" Eso es muy importante tenerlo en cuenta, y a su vez justifica la cantidad de dinero que estas empresas han gastado en GPU, se busca tener el balance entre calidad de software y la disponibilidad de hardware. Podríamos imaginar embeddings de infinitas dimensiones pero es imposible computacionalmente

"Word embeddings can have varying dimensions, from one to thousands. A higher dimensionality might capture more nuanced relationships but at the cost of computational efficiency."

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

Ahora hay que convertir esos tokens en valores numericos enteros. Lo que hacemos es construir un vocabulario, este define como mapeamos cada palabra única y caracter especial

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
    ("'",)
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


# BYTE PAIR ENCONDING TOKENIZER

Este es un algoritmo mucho mas sofisticado, de hecho se usó para GPT-2 y GPT-3. Implementarlo no es de nuestro interés, y para eso podemos usar `pip install tiktoken` 

```python
from importlib.metadata import version
import tiktoken

tokenizer = tiktoken.get_encoding("gpt2")
text = (
    "Hello, do you like tea? <|endoftext|> In the sunlit terraces"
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

gracias a esto el tanto el tokenizer y el LLM que se entrene con el podrá manejar cualquier texto, incluso si el texto tiene palabras que no conoce de su entrenamiento