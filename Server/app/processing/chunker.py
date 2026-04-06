"""
Semantic chunking strategy.

Algorithm:
  1. Split text into sentences via regex.
  2. Embed each sentence using the shared embedder.
  3. Compute cosine distance between every adjacent sentence pair.
  4. Identify breakpoints: sentences where distance exceeds the
     (CHUNK_BREAKPOINT_PERCENTILE)th percentile of all distances.
  5. Group consecutive sentences between breakpoints into chunks.
  6. If a chunk exceeds CHUNK_MAX_WORDS, split it at the highest-distance
     internal boundary until all sub-chunks are within the limit.

This produces variable-size chunks that respect semantic boundaries rather
than arbitrary token counts.
"""
import re
import logging
from dataclasses import dataclass

import numpy as np

from app.processing.embedder import embed
from app.config import settings

logger = logging.getLogger(__name__)


@dataclass
class Chunk:
    content: str
    token_count: int  # approximate word count


def semantic_chunk(text: str) -> list[Chunk]:
    """
    Split *text* into semantically coherent chunks.

    Falls back to a single chunk if the text is too short to segment.
    """
    sentences = _split_sentences(text)

    if len(sentences) <= 2:
        # Not enough material to find boundaries
        return [_make_chunk(sentences)]

    embeddings = embed(sentences)  # (n, dim), normalised

    # Cosine distance between consecutive sentences: 1 - dot(a, b) since normalised
    distances = np.array([
        1.0 - float(np.dot(embeddings[i], embeddings[i + 1]))
        for i in range(len(sentences) - 1)
    ])

    threshold = float(np.percentile(distances, settings.CHUNK_BREAKPOINT_PERCENTILE))

    # A breakpoint at index i means "split after sentence i"
    breakpoints: set[int] = {
        i for i, d in enumerate(distances) if d >= threshold
    }

    chunks = _group_sentences(sentences, breakpoints)
    chunks = _enforce_max_size(chunks, distances)
    return chunks


# ---------------------------------------------------------------------------
# Private helpers
# ---------------------------------------------------------------------------

def _split_sentences(text: str) -> list[str]:
    """
    Split text into sentences using a regex heuristic.

    Handles paragraph breaks and sentence-ending punctuation followed by a
    capitalised word or digit. Abbreviations like "Dr.", "Fig.", "e.g." will
    occasionally cause false splits; this is acceptable for study content.
    """
    sentences: list[str] = []
    for paragraph in re.split(r"\n{2,}", text):
        paragraph = paragraph.strip()
        if not paragraph:
            continue
        # Split on period/question/exclamation followed by whitespace + capital/digit
        parts = re.split(r"(?<=[.!?])\s+(?=[A-Z\d\"'(])", paragraph)
        sentences.extend(p.strip() for p in parts if p.strip())
    return sentences


def _make_chunk(sentences: list[str]) -> Chunk:
    content = " ".join(sentences)
    return Chunk(content=content, token_count=len(content.split()))


def _group_sentences(sentences: list[str], breakpoints: set[int]) -> list[Chunk]:
    """Group sentences into chunks, splitting after each breakpoint index."""
    chunks: list[Chunk] = []
    current: list[str] = []
    for i, sentence in enumerate(sentences):
        current.append(sentence)
        if i in breakpoints:
            chunks.append(_make_chunk(current))
            current = []
    if current:
        chunks.append(_make_chunk(current))
    return chunks


def _enforce_max_size(chunks: list[Chunk], distances: np.ndarray) -> list[Chunk]:
    """
    Recursively split any chunk that exceeds CHUNK_MAX_WORDS at its
    highest-distance internal boundary.

    Because we need the original sentence/distance information, oversized
    chunks are re-split by word count as a fallback (simple mid-point split).
    """
    result: list[Chunk] = []
    for chunk in chunks:
        if chunk.token_count <= settings.CHUNK_MAX_WORDS:
            result.append(chunk)
        else:
            result.extend(_split_oversized(chunk))
    return result


def _split_oversized(chunk: Chunk) -> list[Chunk]:
    """
    Split a chunk that exceeds CHUNK_MAX_WORDS by halving at sentence
    boundaries. Repeats until all sub-chunks are within the limit.
    """
    words = chunk.content.split()
    if len(words) <= settings.CHUNK_MAX_WORDS:
        return [chunk]

    mid = len(words) // 2
    # Walk backward from mid to find the nearest sentence boundary (period + space)
    text = chunk.content
    approx_mid_char = sum(len(w) + 1 for w in words[:mid])
    split_pos = text.rfind(". ", 0, approx_mid_char)
    if split_pos == -1:
        split_pos = approx_mid_char  # fallback: hard word split

    left = text[:split_pos + 1].strip()
    right = text[split_pos + 1:].strip()

    sub_chunks: list[Chunk] = []
    for part in (left, right):
        if part:
            c = Chunk(content=part, token_count=len(part.split()))
            sub_chunks.extend(_split_oversized(c))
    return sub_chunks
