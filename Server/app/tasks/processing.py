"""
ARQ background task: process an uploaded thesis document.

Pipeline:
  1. Download raw bytes from R2.
  2. Split into sections (DOCX Heading 1 → PDF font-size → regex → whole-doc fallback).
  3. Clean each section's text.
  4. Chunk + embed the full document (all sections concatenated) for retrieval.
  5. Summarize each section individually via Claude Haiku.
  6. Persist DocumentSection rows (title, content, summary).
  7. Persist DocumentChunk rows (embeddings).
  8. Set document status → ready.

On any unrecoverable failure the document status is set to 'failed' with a
truncated reason string. Section summarization failures are non-fatal —
the section is stored with summary=None and processing continues.
"""
from __future__ import annotations

import asyncio
import gc
import logging
import re
from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.config import settings
from app.core.storage import StorageError, download_file
from app.db.session import SessionLocal
from app.models.chunk import DocumentChunk
from app.models.document import Document, DocumentStatus
from app.models.section import DocumentSection
from app.models.citation import DocumentCitation
from app.processing.chunker import semantic_chunk
from app.processing.cleaner import clean_text
from app.processing.embedder import embed
from app.processing.metadata_extractor import extract_citation_metadata
from app.processing.splitter import split_sections
from app.processing.summarizer import summarize

logger = logging.getLogger(__name__)


async def process_document(ctx: dict, document_id: int) -> None:
    """ARQ task entry point."""
    db: Session = SessionLocal()
    doc: Document | None = None

    try:
        doc = db.query(Document).filter(Document.id == document_id).first()
        if doc is None:
            logger.error(f"process_document: document_id={document_id} not found, skipping")
            return

        logger.info(f"Processing document_id={document_id} ({doc.original_filename})")

        # --- 1. Download ---
        try:
            raw = download_file(doc.storage_key)
        except StorageError as exc:
            _fail(db, doc, f"R2 download failed: {exc}")
            return

        # --- 2. Split into sections ---
        sections = split_sections(raw, doc.mime_type)
        del raw  # free document bytes — no longer needed after splitting
        if not sections:
            _fail(
                db, doc,
                "No readable text found. Ensure your document contains selectable text "
                "(image-only PDFs are not supported)."
            )
            return

        # --- 3. Clean section content ---
        for section in sections:
            section.content = clean_text(section.content)

        sections = [s for s in sections if s.content.strip()]
        if not sections:
            _fail(db, doc, "Document contained no usable text after cleaning.")
            return

        sections = _drop_back_matter(sections)
        # Drop sections too thin to produce a meaningful summary — typically
        # subsection headings whose body text was absorbed by the next heading.
        sections = [s for s in sections if len(s.content.split()) >= MIN_PERSIST_WORDS]
        logger.info(f"document_id={document_id}: {len(sections)} section(s) detected")

        # --- 4. Chunk + embed the full document ---
        full_text = "\n\n".join(s.content for s in sections)
        chunks = semantic_chunk(full_text)
        chunk_count = len(chunks)
        if chunks:
            embeddings = embed([c.content for c in chunks])

            db.query(DocumentChunk).filter(DocumentChunk.document_id == doc.id).delete()
            for idx, (chunk, emb) in enumerate(zip(chunks, embeddings)):
                db.add(DocumentChunk(
                    document_id=doc.id,
                    chunk_index=idx,
                    content=chunk.content,
                    token_count=chunk.token_count,
                    embedding=emb.tolist(),
                ))
            del embeddings
        else:
            logger.warning(f"document_id={document_id}: semantic chunking produced no chunks")

        # Release large objects before the LLM calls
        del chunks
        del full_text
        gc.collect()

        # --- 5. Extract citation metadata + summarize sections in parallel ---
        full_text_for_meta = sections[0].content
        citation_meta, summaries = await asyncio.gather(
            extract_citation_metadata(full_text_for_meta),
            _summarize_parallel(sections, doc.original_filename, document_id),
        )

        db.query(DocumentCitation).filter(DocumentCitation.document_id == doc.id).delete()
        db.add(DocumentCitation(
            document_id=doc.id,
            authors=citation_meta.authors,
            title=citation_meta.title or doc.original_filename,
            year=citation_meta.year,
            institution=citation_meta.institution,
            thesis_type=citation_meta.thesis_type,
            doi=citation_meta.doi,
            url=citation_meta.url,
            source="extracted",
        ))

        # --- 6. Persist sections ---
        db.query(DocumentSection).filter(DocumentSection.document_id == doc.id).delete()

        for idx, (section, summary_text) in enumerate(zip(sections, summaries)):
            db.add(DocumentSection(
                document_id=doc.id,
                section_index=idx,
                title=section.title,
                content=section.content,
                summary=summary_text,
                model=settings.SUMMARY_MODEL if summary_text else None,
                created_at=datetime.now(timezone.utc),
            ))

        # --- 7. Mark ready ---
        doc.status = DocumentStatus.ready
        db.commit()
        logger.info(
            f"document_id={document_id} processed successfully "
            f"({len(sections)} section(s), {chunk_count} chunks)"
        )

    except BaseException as exc:
        logger.exception(f"Unexpected error processing document_id={document_id}: {exc}")
        if doc is not None:
            try:
                _fail(db, doc, f"{type(exc).__name__}: {str(exc)[:200]}")
            except Exception:
                pass
        raise
    finally:
        db.close()
        gc.collect()


_SUMMARIZE_SEMAPHORE: asyncio.Semaphore | None = None


def init_semaphore() -> None:
    """Call once from worker startup() to bind the semaphore to the event loop."""
    global _SUMMARIZE_SEMAPHORE
    _SUMMARIZE_SEMAPHORE = asyncio.Semaphore(5)


def _get_semaphore() -> asyncio.Semaphore:
    global _SUMMARIZE_SEMAPHORE
    if _SUMMARIZE_SEMAPHORE is None:
        _SUMMARIZE_SEMAPHORE = asyncio.Semaphore(5)
    return _SUMMARIZE_SEMAPHORE


async def _summarize_one(section, fallback_name: str, idx: int, document_id: int) -> str | None:
    async with _get_semaphore():
        try:
            return await summarize(section.content, section.title or fallback_name)
        except Exception as exc:
            logger.warning(
                f"Summarization failed for section {idx} of document_id={document_id}: {exc}"
            )
            return None


async def _summarize_parallel(sections, fallback_name: str, document_id: int) -> list[str | None]:
    """
    Summarize up to MAX_SUMMARIZED_SECTIONS sections using a two-tier priority:
      2 — whitelist keyword match (guaranteed core academic content)
      1 — long section >= MIN_SUMMARY_WORDS (domain-specific content)
      0 — skip (short boilerplate)

    Within each tier sections are kept in document order, so display order
    in the UI is never affected.
    """
    scored = sorted(
        ((idx, section, _summary_priority(section)) for idx, section in enumerate(sections)),
        key=lambda t: (-t[2], t[0]),  # priority desc, then document order
    )

    chosen = {idx for idx, _, priority in scored[:MAX_SUMMARIZED_SECTIONS] if priority > 0}

    results: list[str | None] = [None] * len(sections)
    coros = [
        (idx, _summarize_one(section, fallback_name, idx, document_id))
        for idx, section in enumerate(sections)
        if idx in chosen
    ]
    if coros:
        summaries = await asyncio.gather(*[coro for _, coro in coros])
        for (idx, _), summary in zip(coros, summaries):
            results[idx] = summary
    return results


_BACK_MATTER_RE = re.compile(
    r"^(references|bibliography|works\s+cited|reference\s+list)\s*$",
    re.IGNORECASE,
)

_NUMBER_PREFIX_RE = re.compile(r"^\d+(?:\.\d+)*\.?\s*")

# Sections worth summarizing — standard research paper / thesis structure.
# Chapters (with or without a subtitle) are included; sub-sections (1.1, 2.3…),
# acknowledgements, and appendices are skipped.
_CORE_SECTION_RE = re.compile(
    r"^(?:"
    r"abstract"
    r"|introduction"
    r"|background(?:\s+research)?"
    r"|literature\s+review"
    r"|related\s+work"
    r"|theoretical\s+framework"
    r"|(?:research\s+)?methodology"
    r"|(?:materials\s+and\s+)?methods?"
    r"|results?"
    r"|findings"
    r"|data\s+analysis"
    r"|discussion(?:s)?"
    r"|conclusion(?:s)?"
    r"|summary"
    r"|future\s+work"
    r"|limitations?"
    r"|chapter\s+(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)\b"
    r"|document"  # whole-doc fallback
    r")(?:[:\s,.-].*|\s*)$",
    re.IGNORECASE,
)

MAX_SUMMARIZED_SECTIONS = 20
MIN_SUMMARY_WORDS = 100
MIN_PERSIST_WORDS = 80  # sections below this are thin subsections with no useful body text


def _summary_priority(section) -> int:
    """
    2 — whitelist match: guaranteed core academic section
    1 — long enough to contain substantive content
    0 — skip
    """
    if _is_core_section(section.title):
        return 2
    if len(section.content.split()) >= MIN_SUMMARY_WORDS:
        return 1
    return 0


def _is_core_section(title: str) -> bool:
    stripped = title.strip()
    if _CORE_SECTION_RE.match(stripped):
        return True
    # Strip leading number prefix (e.g. "1." / "1.2." / "5 ") so that
    # "1. Introduction" → "Introduction" and "8. Results" → "Results" match,
    # while "1.3.2 Mind Software Entrainment" → "Mind Software Entrainment"
    # correctly doesn't match (sub-section, not a top-level core section).
    bare = _NUMBER_PREFIX_RE.sub("", stripped).strip()
    return bool(_CORE_SECTION_RE.match(bare))


def _drop_back_matter(sections):
    """Remove references/bibliography sections — citation lists add no value to summaries."""
    return [s for s in sections if not _BACK_MATTER_RE.match(s.title.strip())]


def _fail(db: Session, doc: Document, reason: str) -> None:
    doc.status = DocumentStatus.failed
    doc.failure_reason = reason[:255]
    db.commit()
    logger.error(f"document_id={doc.id} failed: {reason}")
