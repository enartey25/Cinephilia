"""
Sentence embeddings via fastembed (ONNX runtime, no torch), so the same model runs in the
nightly batch job and, lazily, in the API for free-text queries (~90 MB on disk).
"""

import os
import threading

import numpy as np

MODEL_NAME = os.getenv("EMBED_MODEL", "sentence-transformers/all-MiniLM-L6-v2")
DIM = 384
CACHE_DIR = os.getenv(
    "FASTEMBED_CACHE",
    os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), ".fastembed"),
)

_model = None
_lock = threading.Lock()


def _get():
    global _model
    if _model is None:
        with _lock:
            if _model is None:
                from fastembed import TextEmbedding
                threads = int(os.getenv("EMBED_THREADS", "0")) or None
                _model = TextEmbedding(MODEL_NAME, cache_dir=CACHE_DIR, threads=threads)
    return _model


def embed(texts: list[str], batch_size: int = 64) -> np.ndarray:
    vecs = np.asarray(list(_get().embed(texts, batch_size=batch_size)), dtype=np.float32)
    norms = np.linalg.norm(vecs, axis=1, keepdims=True)
    return vecs / np.maximum(norms, 1e-12)


def to_pg(vec: np.ndarray) -> str:
    """Vector literal for pgvector: '[0.1,0.2,...]' (cast with ::halfvec)."""
    return "[" + ",".join(f"{x:.5f}" for x in vec) + "]"


def from_pg(text: str) -> np.ndarray:
    return np.array(text.strip("[]").split(","), dtype=np.float32)


if __name__ == "__main__":  # used by the Dockerfile to pre-download the model
    print(embed(["warm-up"]).shape)
