from __future__ import annotations

from dataclasses import dataclass

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.config import settings
from app.processing.embedder import embed


@dataclass
class RetrievedChunk:
    content: str
    document_id: int
    chunk_index: int
    similarity: float


def retrieve_chunks(
    db: Session,
    document_ids: list[int],
    query: str,
    top_k: int | None = None,
) -> list[RetrievedChunk]:
    """
    Embed `query` and return the most similar chunks from the given documents.

    Uses pgvector cosine distance via the HNSW index on document_chunks.
    Returns results ordered by descending similarity.
    """
    if not document_ids:
        return []

    k = top_k if top_k is not None else settings.RAG_TOP_K
    vec = embed([query])[0].tolist()

    rows = db.execute(
        text(
            """
            SELECT content, document_id, chunk_index,
                   1 - (embedding <=> CAST(:vec AS vector)) AS similarity
            FROM document_chunks
            WHERE document_id = ANY(:doc_ids)
            ORDER BY embedding <=> CAST(:vec AS vector)
            LIMIT :k
            """
        ),
        {"vec": str(vec), "doc_ids": document_ids, "k": k},
    ).fetchall()

    return [
        RetrievedChunk(
            content=row.content,
            document_id=row.document_id,
            chunk_index=row.chunk_index,
            similarity=float(row.similarity),
        )
        for row in rows
    ]
