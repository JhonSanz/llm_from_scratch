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

> En self-attention nuestro objetivo es calcular los **Context vectors** $z^i$ para cada elemento $xî$ de la secuencia de entrada 
>
> El **Context vectors** puede entenderse como un embedding vector enriquecido

Concentrémonos en el elmento de entrada $x^{(2)}$ el cual corresponde con "journey", y su correspondiente context vector $z^{(2)}$. Ese enhanced context vector $z^{(2)}$ es un embedding que contiene información acerca de $x^{(2)}$ y todos los otros input elements $x^{(1)}$ to $x^{(T)}$

"Context vectors play a crucial role in self-attention. Their purpose is to create enriched representations of each element in an input sequence (like a sentence) by incorporating information from all other elements in the sequence (figure 3.7). This is essential in LLMs, which need to understand the relationship and relevance of words in a sentence to each other."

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