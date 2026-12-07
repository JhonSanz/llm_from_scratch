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