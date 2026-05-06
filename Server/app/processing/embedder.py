"""
Module-level singleton for the sentence-transformers embedding model.

The model is loaded once on first use and reused across calls within the
same worker process. This avoids repeated expensive model initialisation.
"""
import logging
from typing import Optional

import numpy as np
from sentence_transformers import SentenceTransformer

from app.config import settings

logger = logging.getLogger(__name__)

_model: Optional[SentenceTransformer] = None


def _get_model() -> SentenceTransformer:
    global _model
    if _model is None:
        logger.info(f"Loading embedding model: {settings.EMBEDDING_MODEL}")
        _model = SentenceTransformer(settings.EMBEDDING_MODEL, device="cpu")
        logger.info("Embedding model loaded")
    return _model


def embed(texts: list[str], batch_size: int = 16) -> np.ndarray:
    """
    Embed a list of texts.

    Returns:
        Float32 array of shape (len(texts), EMBEDDING_DIM), L2-normalised.
        Normalised embeddings make cosine similarity equivalent to dot product.
    """
    if not texts:
        return np.empty((0, settings.EMBEDDING_DIM), dtype=np.float32)
    model = _get_model()
    # convert_to_tensor=False + convert_to_numpy=True returns float32 directly
    # for all-MiniLM-L6-v2; no secondary .astype() copy needed
    result = model.encode(
        texts,
        normalize_embeddings=True,
        show_progress_bar=False,
        convert_to_numpy=True,
        batch_size=batch_size,
    )
    return result if result.dtype == np.float32 else result.astype(np.float32)
