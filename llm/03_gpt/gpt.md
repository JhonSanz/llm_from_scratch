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

