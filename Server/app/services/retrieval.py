"""
Retrieval service: Dense cosine similarity + Maximal Marginal Relevance (MMR).

Usage:
    chunks = retrieve(db, document_id=1, query="photosynthesis", k=5)

Pipeline:
  1. Embed query with the shared embedder.
  2. Fetch top `fetch_k` candidates from pgvector ordered by cosine distance.
  3. Apply MMR to select `k` diverse chunks from the candidates.

MMR balances relevance to the query against redundancy among selected chunks:
    score(c) = λ * cosine(query, c) - (1 - λ) * max(cosine(c, s) for s in selected)
"""
import logging
from typing import Optional

import numpy as np
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.models.chunk import DocumentChunk
from app.processing.embedder import embed

logger = logging.getLogger(__name__)

_DEFAULT_K = 5
_DEFAULT_FETCH_K = 20
_DEFAULT_LAMBDA = 0.5  # 0 = max diversity, 1 = max relevance


def retrieve(
    db: Session,
    document_id: int,
    query: str,
    k: int = _DEFAULT_K,
    fetch_k: int = _DEFAULT_FETCH_K,
    lambda_mult: float = _DEFAULT_LAMBDA,
) -> list[DocumentChunk]:
    """
    Retrieve the top-k most relevant and diverse chunks for *query*.

    Args:
        db:          SQLAlchemy session.
        document_id: Restrict retrieval to chunks of this document.
        query:       Natural language query string.
        k:           Number of final chunks to return.
        fetch_k:     Number of candidates to fetch from pgvector before MMR.
                     Must be >= k.
        lambda_mult: MMR lambda (0–1). Higher = more relevance, less diversity.

    Returns:
        List of DocumentChunk objects, ordered by MMR score (best first).
    """
    if fetch_k < k:
        fetch_k = k

    query_emb = embed([query])[0]  # (384,)

    candidates = _fetch_candidates(db, document_id, query_emb, fetch_k)
    if not candidates:
        return []

    if len(candidates) <= k:
        return candidates

    return _mmr(query_emb, candidates, k, lambda_mult)


def _fetch_candidates(
    db: Session,
    document_id: int,
    query_emb: np.ndarray,
    fetch_k: int,
) -> list[DocumentChunk]:
    """
    Use pgvector's cosine distance operator (<=>)  to fetch the nearest chunks.
    """
    # pgvector expects the embedding as a list literal: '[0.1, 0.2, ...]'
    emb_literal = _to_pgvector_literal(query_emb)

    rows = (
        db.query(DocumentChunk)
        .filter(DocumentChunk.document_id == document_id)
        .order_by(
            text(f"embedding <=> '{emb_literal}'::vector")
        )
        .limit(fetch_k)
        .all()
    )
    return rows


def _mmr(
    query_emb: np.ndarray,
    candidates: list[DocumentChunk],
    k: int,
    lambda_mult: float,
) -> list[DocumentChunk]:
    """
    Maximal Marginal Relevance selection.

    Returns k chunks that maximise:
        λ * relevance_to_query  -  (1-λ) * max_similarity_to_selected
    """
    # Build embedding matrix from stored vectors
    emb_matrix = np.array([c.embedding for c in candidates], dtype=np.float32)
    # emb_matrix rows are already L2-normalised (stored that way at write time)

    relevance = emb_matrix @ query_emb  # (n,) — cosine similarity to query

    selected_indices: list[int] = []
    remaining: list[int] = list(range(len(candidates)))

    for _ in range(k):
        if not remaining:
            break

        if not selected_indices:
            # First pick: most relevant to query
            best = max(remaining, key=lambda i: relevance[i])
        else:
            # Subsequent picks: balance relevance vs redundancy
            selected_embs = emb_matrix[selected_indices]  # (s, dim)
            best = max(
                remaining,
                key=lambda i: (
                    lambda_mult * relevance[i]
                    - (1.0 - lambda_mult) * float(np.max(emb_matrix[i] @ selected_embs.T))
                ),
            )

        selected_indices.append(best)
        remaining.remove(best)

    return [candidates[i] for i in selected_indices]


def _to_pgvector_literal(arr: np.ndarray) -> str:
    """Convert a numpy vector to the pgvector literal string format '[v1,v2,...]'."""
    return "[" + ",".join(f"{v:.8f}" for v in arr.tolist()) + "]"
