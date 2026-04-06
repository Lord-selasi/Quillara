"""
ARQ background task: process an uploaded document through the full pipeline.

Pipeline:
  1. Download raw bytes from R2.
  2. Extract text (PyMuPDF / python-docx / txt).
  3. Clean text (rule-based normalisation).
  4. Semantic chunk.
  5. Embed chunks (all-MiniLM-L6-v2).
  6. Persist chunks + embeddings to document_chunks.
  7. Generate and cache a summary via Claude Haiku.
  8. Set document status → ready.

On any failure the document status is set to 'failed' with a truncated reason.
"""
import logging

from sqlalchemy.orm import Session

from app.core.storage import StorageError, download_file
from app.db.session import SessionLocal
from app.models.chunk import DocumentChunk
from app.models.document import Document, DocumentStatus
from app.models.summary import DocumentSummary
from app.processing.chunker import semantic_chunk
from app.processing.cleaner import clean_text
from app.processing.embedder import embed
from app.processing.extractor import ExtractionError, extract_text
from app.processing.summarizer import summarize
from app.config import settings

logger = logging.getLogger(__name__)


async def process_document(ctx: dict, document_id: int) -> None:
    """
    ARQ task entry point.

    ctx is the ARQ job context dict (contains redis connection, job id, etc.).
    """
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

        # --- 2. Extract ---
        try:
            text = extract_text(raw, doc.mime_type)
        except ExtractionError as exc:
            _fail(db, doc, f"Text extraction failed: {exc}")
            return

        if not text.strip():
            _fail(db, doc, "Document contains no extractable text (possibly image-only PDF)")
            return

        # --- 3. Clean ---
        text = clean_text(text)

        # --- 4 & 5. Chunk + Embed ---
        chunks = semantic_chunk(text)
        if not chunks:
            _fail(db, doc, "Chunking produced no output")
            return

        contents = [c.content for c in chunks]
        embeddings = embed(contents)  # (n, 384), float32

        # --- 6. Persist chunks ---
        # Remove any previously stored chunks (e.g. from a failed retry)
        db.query(DocumentChunk).filter(DocumentChunk.document_id == doc.id).delete()

        for idx, (chunk, emb) in enumerate(zip(chunks, embeddings)):
            db.add(DocumentChunk(
                document_id=doc.id,
                chunk_index=idx,
                content=chunk.content,
                token_count=chunk.token_count,
                embedding=emb.tolist(),
            ))

        # --- 7. Summarize + cache ---
        existing_summary = (
            db.query(DocumentSummary)
            .filter(DocumentSummary.document_id == doc.id)
            .first()
        )
        if existing_summary is None:
            try:
                summary_text = await summarize(text, doc.original_filename)
                db.add(DocumentSummary(
                    document_id=doc.id,
                    summary=summary_text,
                    model=settings.SUMMARY_MODEL,
                ))
            except Exception as exc:
                # Summary failure is non-fatal — log and continue
                logger.warning(
                    f"Summarization failed for document_id={document_id}: {exc}"
                )

        # --- 8. Mark ready ---
        doc.status = DocumentStatus.ready
        db.commit()
        logger.info(f"document_id={document_id} processed successfully ({len(chunks)} chunks)")

    except Exception as exc:
        logger.exception(f"Unexpected error processing document_id={document_id}: {exc}")
        if doc is not None:
            _fail(db, doc, f"Unexpected error: {exc}")
        raise
    finally:
        db.close()


def _fail(db: Session, doc: Document, reason: str) -> None:
    doc.status = DocumentStatus.failed
    doc.failure_reason = reason[:255]
    db.commit()
    logger.error(f"document_id={doc.id} failed: {reason}")
