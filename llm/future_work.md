# Future work

## Clasificador tipo BERT como guardrail y router para un chatbot

La idea surgió estudiando causal attention (capítulo 3.5). Un cliente quiere un chatbot para su negocio de venta de artículos de jardinería, y en lugar de mandar todos los mensajes directo a un LLM se pone antes un clasificador pequeño tipo BERT que decide qué hacer con cada mensaje

- **Guardrail**. Filtra lo que no tiene que ver con el negocio (temas ajenos, abuso, intentos de manipular al bot) antes de que llegue al LLM.
- **Router**. Si el usuario pregunta "¿cuál es el mejor fertilizante para x?" el clasificador lo etiqueta como `recomendacion_producto` y lo manda a esa parte del flujo.

En la práctica es un solo modelo que clasifica cada mensaje en una intención, y algunas de esas intenciones significan "esto no pasa"

### Por qué un encoder sirve para esto

Conecta directo con lo que vimos de la máscara causal. BERT es un modelo **encoder** con atención completa, cada token ve la frase entera (antes y después), y está entrenado para entender texto que ya existe. Para clasificar se le pone encima una capa pequeña que convierte el vector de la frase en una de las N intenciones, y se afina con datos propios

GPT también puede clasificar, pero lo hace generando el nombre de la etiqueta. Funciona porque es enorme y vio muchísimo texto, aunque su diseño está pensado para generar

### Qué dicen los benchmarks

No hay un ganador absoluto, pero los estudios coinciden bastante. **Con datos etiquetados un BERT afinado suele igualar o superar a un LLM usado sin entrenamiento (zero-shot), y cuesta mucho menos por consulta.** El LLM gana cuando hay pocos ejemplos o las intenciones cambian seguido

- En los benchmarks clásicos de intención, BANKING77 (77 intenciones bancarias) y CLINC150 (150 intenciones de varios dominios), un BERT afinado con todos los datos llega a 93.66 % y 96.93 % de precisión ([Casanueva et al., 2020](https://arxiv.org/pdf/2003.04807)).
- [Bucher y Martini (2024)](https://arxiv.org/abs/2406.08660) compararon ChatGPT (GPT-3.5 y GPT-4) y Claude Opus en zero-shot contra modelos tipo BERT afinados en cuatro tareas (sentimiento, aprobación, emociones y posición política). Con una cantidad moderada de datos los afinados ganaron en las cuatro, aunque los autores aclaran que el tema no está cerrado.
- [Edwards y Camacho-Collados (2024)](https://arxiv.org/pdf/2403.17661) y [este estudio de 2023](https://arxiv.org/pdf/2308.10092) llegan a algo parecido, modelos pequeños afinados por encima de LLMs con pocos ejemplos en el prompt.
- [Arora et al. (2024)](https://arxiv.org/html/2410.01627v1) comparan LLMs con ejemplos en el prompt contra sentence transformers afinados (SetFit) para intención. La capacidad del LLM de detectar mensajes fuera de alcance depende mucho de cómo se definen las etiquetas y de cuántas hay.
- [When Do LLMs Replace Fine-Tuned NLU? (2026)](https://arxiv.org/pdf/2608.20371) reporta empate en CLINC150 (Claude Haiku zero-shot 89.1 % vs RoBERTa afinado 88.5 %), mientras que en ATIS RoBERTa gana por 11.8 puntos. El LLM detecta mejor lo fuera de alcance. Hay otro estudio de 2026 que evalúa [41 modelos abiertos en zero-shot](https://www.alphaxiv.org/abs/2607.27421) sobre los mismos datasets. De estos dos solo vi el resumen, falta leerlos completos.

| situación | suele convenir |
|---|---|
| cientos o miles de ejemplos etiquetados por intención | BERT o RoBERTa afinado |
| muy pocos ejemplos o ninguno | LLM con buen prompt |
| intenciones que cambian seguido | LLM, basta con cambiar el prompt sin reentrenar |
| detectar mensajes fuera de alcance | el LLM suele hacerlo mejor |
| muchas consultas por segundo, latencia y costo bajos | BERT (~110 M parámetros, milisegundos en CPU) |
| etiquetas ambiguas o muy parecidas entre sí | BERT afinado aprende las fronteras exactas de los datos |

Lo que hacen muchos equipos es combinar los dos. Arrancan con un LLM (o lo usan para etiquetar datos) y cuando ya tienen suficientes ejemplos afinan un modelo pequeño para producción

### Cómo se vería el flujo

```
mensaje del cliente
        │
        ▼
 clasificador (BERT pequeño, ~10 ms en CPU)
        │
        ├── recomendacion_producto ──► búsqueda en catálogo + LLM que redacta la respuesta
        ├── estado_pedido          ──► consulta a la API de pedidos (sin LLM)
        ├── devoluciones           ──► política de devoluciones + flujo guiado
        ├── cuidado_plantas        ──► LLM con base de conocimiento (RAG)
        ├── horarios_ubicacion     ──► respuesta fija
        ├── fuera_de_alcance       ──► "solo puedo ayudarte con temas de jardinería…"
        └── abuso / manipulación   ──► se bloquea, no llega al LLM
```

Con el ejemplo del fertilizante, el flujo de `recomendacion_producto` busca en el catálogo los fertilizantes en stock y le pasa esa lista al LLM para que redacte la recomendación. Así el LLM solo recomienda lo que el negocio realmente vende

Ventajas

- **Costo y latencia**. Muchos mensajes ("¿dónde está mi pedido?", "¿a qué hora abren?") se resuelven con una consulta o una respuesta fija, sin LLM.
- **Control**. Cada flujo tiene su propio prompt, herramientas y reglas, lo que es más fácil de probar y mantener que un solo prompt gigante.
- **Primera línea de defensa**. Lo que no es de jardinería se queda afuera antes de llegar al LLM.

### Cosas a tener en cuenta

1. **Contexto de la conversación**. "¿y para rosas?" solo no dice nada. Hay que darle al clasificador el turno anterior (o un resumen corto), o tener una intención `seguimiento` que mantenga el flujo activo.
2. **Umbral de confianza**. Si la probabilidad más alta queda debajo de un umbral (por ejemplo 0.7) se manda a un LLM general o se pide aclaración. Lo fuera de alcance es donde los clasificadores afinados son más débiles, entonces esa clase necesita muchos ejemplos variados.
3. **Mensajes con varias intenciones**. "Quiero devolver la manguera y comprar una mejor" son dos. Se maneja con clasificación multietiqueta o mandándolo a un flujo general cuando hay ambigüedad.
4. **Idioma**. El BERT original es solo en inglés. Para español sirven modelos multilingües o entrenados en español como mDeBERTa, BETO o un sentence transformer multilingüe.
5. **Seguridad**. Un clasificador de temas no alcanza contra prompt injection. Existen clasificadores hechos para eso, como Prompt Guard de Meta (basado en mDeBERTa), y además el LLM final debe tener sus propias instrucciones y no tener permisos que no necesita.

### De dónde salen los datos

Esta es la parte que más trabajo da

1. **Arrancar con pocos ejemplos**. Con SetFit bastan unos 10 a 20 ejemplos por intención para tener algo funcionando.
2. **Generar más con un LLM**. Pedirle variaciones realistas de cada intención (errores de ortografía, jerga local, mensajes cortos) y revisarlas a mano.
3. **Aprender de los mensajes reales**. Ya en producción guardar los mensajes de baja confianza, etiquetarlos y reentrenar cada cierto tiempo.

### Entrenamiento local

BERT no se entrena desde cero (el preentrenamiento original tomó días en TPUs). Se toma un modelo preentrenado y se **afina** para las intenciones del negocio

| enfoque | datos | en CPU | en GPU |
|---|---|---|---|
| SetFit (sentence transformer + clasificador simple) | 10–20 ejemplos por intención | minutos | segundos |
| afinar el modelo completo (multilingual MiniLM, mDeBERTa-base) | cientos o miles de ejemplos | decenas de minutos a un par de horas | minutos |

Tiempos aproximados. Mi máquina (28 hilos, 31 GB de RAM, RTX 5070 de 12 GB) va sobrada para esto

> La serie RTX 50 necesita PyTorch compilado para CUDA 12.8 (el índice `cu128`), con versiones viejas no reconoce la GPU

### Despliegue en una VPS

| modelo | parámetros | en disco | cuantizado int8 |
|---|---|---|---|
| paraphrase-multilingual-MiniLM-L12 | ~118 M | ~470 MB | ~120 MB |
| mDeBERTa-v3-base | ~280 M | ~1.1 GB | ~300 MB |

1. Exportar a **ONNX** y cuantizar a int8. Queda unas 4 veces más pequeño y más rápido en CPU con casi la misma precisión.
2. Servirlo con **ONNX Runtime**, así la VPS no necesita torch.
3. Exponerlo con una API pequeña (FastAPI con un endpoint `/clasificar` que devuelve intención y confianza).

Con una VPS de 2 vCPU y 4 GB de RAM alcanza. Un mensaje corto se clasifica en unos 10 a 30 ms, entonces un núcleo atiende decenas de mensajes por segundo. El cuello de botella va a ser el LLM que redacta las respuestas

### Siguientes pasos

- [ ] Leer completos los dos estudios de 2026 sobre intención con LLMs.
- [ ] Definir las intenciones del chatbot de jardinería, sin categorías que se solapen.
- [ ] Generar y revisar ejemplos por intención, con énfasis en `fuera_de_alcance`.
- [ ] Prototipo con SetFit en la GPU y medir precisión por intención.
- [ ] Elegir el umbral de confianza mirando los errores.
- [ ] Exportar a ONNX, cuantizar y comparar precisión antes y después.
- [ ] API con FastAPI y prueba de latencia en una VPS pequeña.
- [ ] Comparar contra un LLM en zero-shot con los mismos datos de prueba.

## Ver cómo una red cambia las dimensiones de un vector

La idea surgió estudiando la feed forward del GPT (capítulo 4.3), que expande cada token de 768 a 3072 dimensiones y luego lo contrae otra vez a 768. Son dos experimentos visuales, uno que sube de dimensión y otro que baja.

### Experimento 1: levantar dos círculos de 2D a 3D

Dos círculos, uno dentro del otro, no se pueden separar con una línea recta en 2D. Si se agrega una tercera coordenada $z = x^2 + y^2$, el círculo de afuera sube y el de adentro se queda abajo, y en 3D un plano horizontal los separa.

```python
import numpy as np
import matplotlib.pyplot as plt

t = np.linspace(0, 2 * np.pi, 200)
adentro = np.c_[0.5 * np.cos(t), 0.5 * np.sin(t)] + np.random.normal(0, 0.05, (200, 2))
afuera  = np.c_[1.5 * np.cos(t), 1.5 * np.sin(t)] + np.random.normal(0, 0.05, (200, 2))

fig = plt.figure(figsize=(10, 4))

ax = fig.add_subplot(1, 2, 1)
ax.scatter(*adentro.T, s=5)
ax.scatter(*afuera.T, s=5)
ax.set_title("2D: no se separan con una recta")

ax = fig.add_subplot(1, 2, 2, projection="3d")
for p in (adentro, afuera):
    ax.scatter(p[:, 0], p[:, 1], (p ** 2).sum(axis=1), s=5)
ax.set_title("3D con z = x² + y²: los separa un plano")

plt.show()
```

Aquí la tercera coordenada la elegimos nosotros. La parte interesante es entrenar una red que la encuentre sola:

```
Linear(2 → 3)  →  activación (GELU o ReLU)  →  Linear(3 → 1)  →  círculo de adentro o de afuera
```

Después de entrenarla se grafican en 3D los 3 valores de la capa oculta de cada punto. Ahí debería verse que la red levantó los puntos para poder separarlos con un plano, que es lo mismo que hace la feed forward del GPT con 3072 dimensiones.

Cosas para probar

- Quitar la activación y comprobar que la red ya no puede separarlos, porque dos capas lineales equivalen a una sola.
- Usar 2 neuronas ocultas en lugar de 3 y ver si alcanza.
- Hacer una animación de la capa oculta durante el entrenamiento para ver cómo se van separando los círculos.

### Experimento 2: bajar de muchas dimensiones a 2D o 3D

Es la dirección contraria y sirve para mirar dentro de un modelo. El gráfico de Word2Vec del capítulo 1, con las aves y las capitales agrupadas, se hizo así, comprimiendo vectores de cientos de dimensiones a 2 para poder dibujarlos.

| herramienta | tipo | qué conserva |
|---|---|---|
| PCA | lineal | las direcciones donde los datos varían más |
| t-SNE | no lineal | los vecinos cercanos, bueno para ver grupos |
| UMAP | no lineal | vecinos cercanos y algo de la estructura global, más rápido que t-SNE |
| autoencoder con cuello de botella de 2 o 3 neuronas | red neuronal | lo que la red necesita para reconstruir el vector |

La prueba concreta es tomar los embeddings de tokens de GPT-2 (la matriz `wte` de 50257 × 768, disponible en `transformers`), elegir unas cuantas palabras de grupos distintos (números, colores, países, verbos) y proyectarlas a 3D con las tres herramientas para comparar qué tan bien se agrupan.

### Siguientes pasos

- [ ] Correr el código de los círculos con $z = x^2 + y^2$.
- [ ] Entrenar la red `2 → 3 → 1` en PyTorch y graficar su capa oculta en 3D.
- [ ] Repetir sin activación y con 2 neuronas ocultas.
- [ ] Animar la capa oculta durante el entrenamiento.
- [ ] Cargar los embeddings de GPT-2 y proyectarlos con PCA, t-SNE y UMAP.
- [ ] Entrenar un autoencoder pequeño con cuello de botella de 3 y comparar con las demás proyecciones.
