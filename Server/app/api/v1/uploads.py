from __future__ import annotations

import logging
from typing import List

from fastapi import APIRouter, Depends, HTTPException, Query, Request, UploadFile, File, status
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import Response
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.file_validator import (
    FileValidationError,
    VirusDetectedError,
    compute_sha256,
    validate_and_scan,
)
from app.core.rate_limiter import upload_rate_limit
from app.core.security import get_current_user
from app.core.storage import StorageError, build_storage_key, delete_file, generate_presigned_url, upload_file
from app.db.session import get_db
from app.models.citation import DocumentCitation
from app.models.document import Document, DocumentStatus
from app.models.user import User
from app.models.summary import DocumentSummary
from app.models.section import DocumentSection
from app.schemas.document import (
    CitationResponse,
    CitationUpdate,
    DocumentDetailResponse,
    DocumentResponse,
    DocumentSectionResponse,
    DocumentSummaryResponse,
    RelatedPaperResponse,
    UploadResponse,
)
from app.config import settings

logger = logging.getLogger(__name__)

router = APIRouter()


@router.post(
    "",
    response_model=UploadResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(upload_rate_limit)],
)
async def upload_document(
    request: Request,
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UploadResponse:
    """
    Upload a study document (PDF, TXT, or DOCX).

    Pipeline:
      1. Read bytes into memory (bounded by MAX_UPLOAD_SIZE_BYTES).
      2. Validate: size, magic-byte MIME, extension, structural parse, ClamAV.
      3. Per-user dedup: if this user already uploaded the same file, return the
         existing record without re-storing.
      4. Enforce the user's document quota (free vs premium).
      5. Upload to R2 and persist DB record.
    """
    # Read into memory — UploadFile.read() streams from the ASGI buffer.
    # We cap at MAX + 1 so we can detect oversize without loading the full file.
    raw = await file.read(settings.MAX_UPLOAD_SIZE_BYTES + 1)

    if len(raw) > settings.MAX_UPLOAD_SIZE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File exceeds the maximum allowed size of {settings.MAX_UPLOAD_SIZE_BYTES // (1024 * 1024)} MB.",
        )

    # Validate and scan — runs synchronous libmagic + ClamAV in a threadpool
    # to avoid blocking the async event loop during CPU/IO-heavy scanning.
    try:
        detected_mime = await run_in_threadpool(validate_and_scan, raw, file.filename or "")
    except VirusDetectedError as exc:
        logger.warning(f"Virus detected in upload from user_id={current_user.id}: {exc}")
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="File rejected: virus or malware detected.",
        )
    except FileValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(exc),
        )

    content_hash = compute_sha256(raw)

    # Per-user dedup: same hash → same user already has this file
    existing = (
        db.query(Document)
        .filter(
            Document.user_id == current_user.id,
            Document.content_hash == content_hash,
            Document.status == DocumentStatus.ready,
        )
        .first()
    )
    if existing:
        return UploadResponse(
            message="File already uploaded. Returning existing record.",
            document=DocumentResponse.model_validate(existing),
        )

    # Quota check
    upload_limit = (
        settings.PREMIUM_TIER_UPLOAD_LIMIT
        if current_user.is_premium
        else settings.FREE_TIER_UPLOAD_LIMIT
    )
    doc_count = (
        db.query(Document)
        .filter(
            Document.user_id == current_user.id,
            Document.status == DocumentStatus.ready,
        )
        .count()
    )
    if doc_count >= upload_limit:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=(
                f"Upload quota reached ({upload_limit} documents). "
                "Upgrade to premium for a higher limit."
                if not current_user.is_premium
                else f"Upload quota of {upload_limit} documents reached."
            ),
        )

    storage_key = build_storage_key(current_user.id, file.filename or "upload")

    # Persist a pending record before touching R2 — if R2 fails we have a record to clean up
    doc = Document(
        user_id=current_user.id,
        original_filename=file.filename or "upload",
        mime_type=detected_mime,
        size_bytes=len(raw),
        content_hash=content_hash,
        storage_key=storage_key,
        status=DocumentStatus.pending,
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)

    try:
        await run_in_threadpool(upload_file, raw, storage_key, detected_mime)
    except StorageError as exc:
        doc.status = DocumentStatus.failed
        doc.failure_reason = "Storage upload failed."
        db.commit()
        logger.error(f"R2 upload failed for document_id={doc.id}: {exc}")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Failed to store file. Please try again.",
        )

    # File is in R2 — enqueue background processing.
    # Status remains 'processing'; the worker will set it to 'ready' or 'failed'.
    doc.status = DocumentStatus.processing
    db.commit()
    db.refresh(doc)

    arq_pool = request.app.state.arq_pool
    await arq_pool.enqueue_job("process_document", doc.id)
    logger.info(f"Enqueued process_document for document_id={doc.id}")

    return UploadResponse(
        message="File uploaded. Processing in background.",
        document=DocumentResponse.model_validate(doc),
    )


class URLImportRequest(BaseModel):
    url: str


@router.post(
    "/from-url",
    response_model=UploadResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(upload_rate_limit)],
)
async def import_from_url(
    request: Request,
    body: URLImportRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UploadResponse:
    """
    Import a paper directly from a URL. Requires Pro plan.

    Accepted inputs:
      - arXiv abstract or PDF URL  (arxiv.org/abs/XXXX | arxiv.org/pdf/XXXX)
      - DOI URL                    (doi.org/10.xxxx)
      - Direct PDF link            (any URL serving application/pdf)

    The fetched PDF is run through the same validation, dedup, quota, and
    processing pipeline as a regular file upload.
    """
    _URL_IMPORT_TRIAL_LIMIT = 1
    if current_user.plan != "pro":
        if current_user.url_imports_used >= _URL_IMPORT_TRIAL_LIMIT:
            raise HTTPException(
                status_code=status.HTTP_402_PAYMENT_REQUIRED,
                detail=f"trial_exhausted:url_import:{current_user.url_imports_used}:{_URL_IMPORT_TRIAL_LIMIT}",
            )

    from app.processing.url_resolver import URLResolveError, resolve_url

    try:
        raw, filename = await resolve_url(body.url)
    except URLResolveError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(exc),
        )
    except Exception as exc:
        logger.error("URL import failed for user_id=%s url=%r: %s", current_user.id, body.url, exc)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Failed to fetch the paper. Check the URL and try again.",
        )

    try:
        detected_mime = validate_and_scan(raw, filename)
    except VirusDetectedError:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="File rejected: virus or malware detected.",
        )
    except FileValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(exc),
        )

    content_hash = compute_sha256(raw)

    existing = (
        db.query(Document)
        .filter(
            Document.user_id == current_user.id,
            Document.content_hash == content_hash,
            Document.status == DocumentStatus.ready,
        )
        .first()
    )
    if existing:
        return UploadResponse(
            message="Paper already in your library.",
            document=DocumentResponse.model_validate(existing),
        )

    upload_limit = (
        settings.PREMIUM_TIER_UPLOAD_LIMIT
        if current_user.is_premium
        else settings.FREE_TIER_UPLOAD_LIMIT
    )
    doc_count = (
        db.query(Document)
        .filter(
            Document.user_id == current_user.id,
            Document.status == DocumentStatus.ready,
        )
        .count()
    )
    if doc_count >= upload_limit:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=(
                f"Upload quota reached ({upload_limit} documents). "
                "Upgrade to premium for a higher limit."
                if not current_user.is_premium
                else f"Upload quota of {upload_limit} documents reached."
            ),
        )

    storage_key = build_storage_key(current_user.id, filename)

    doc = Document(
        user_id=current_user.id,
        original_filename=filename,
        mime_type=detected_mime,
        size_bytes=len(raw),
        content_hash=content_hash,
        storage_key=storage_key,
        status=DocumentStatus.pending,
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)

    try:
        upload_file(raw, storage_key, detected_mime)
    except StorageError as exc:
        doc.status = DocumentStatus.failed
        doc.failure_reason = "Storage upload failed."
        db.commit()
        logger.error("R2 upload failed for document_id=%s: %s", doc.id, exc)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Failed to store file. Please try again.",
        )

    doc.status = DocumentStatus.processing
    if current_user.plan != "pro":
        current_user.url_imports_used = (current_user.url_imports_used or 0) + 1
    db.commit()
    db.refresh(doc)

    arq_pool = request.app.state.arq_pool
    await arq_pool.enqueue_job("process_document", doc.id)
    logger.info("Enqueued process_document for document_id=%s (from URL)", doc.id)

    return UploadResponse(
        message="Paper imported. Processing in background.",
        document=DocumentResponse.model_validate(doc),
    )


@router.get("", response_model=List[DocumentResponse])
def list_documents(
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> List[DocumentResponse]:
    """Return non-pending documents for the authenticated user, newest first."""
    docs = (
        db.query(Document)
        .filter(
            Document.user_id == current_user.id,
            Document.status.in_([
                DocumentStatus.ready,
                DocumentStatus.processing,
                DocumentStatus.failed,
            ]),
        )
        .order_by(Document.created_at.desc())
        .limit(limit)
        .offset(offset)
        .all()
    )
    return [DocumentResponse.model_validate(d) for d in docs]


@router.get("/{document_id}", response_model=DocumentDetailResponse)
def get_document(
    document_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DocumentDetailResponse:
    """
    Return document metadata and a short-lived presigned R2 download URL.
    The URL expires after settings.R2_PRESIGNED_URL_EXPIRES seconds.
    """
    doc = (
        db.query(Document)
        .filter(
            Document.id == document_id,
            Document.user_id == current_user.id,
            Document.status == DocumentStatus.ready,
        )
        .first()
    )
    if not doc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found.",
        )

    try:
        url = generate_presigned_url(doc.storage_key)
    except StorageError:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Could not generate download URL. Please try again.",
        )

    return DocumentDetailResponse(
        **DocumentResponse.model_validate(doc).model_dump(),
        download_url=url,
    )


@router.delete("/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_document(
    document_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    """Delete a document from R2 and remove the DB record."""
    doc = (
        db.query(Document)
        .filter(
            Document.id == document_id,
            Document.user_id == current_user.id,
        )
        .first()
    )
    if not doc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found.",
        )

    try:
        delete_file(doc.storage_key)
    except StorageError as exc:
        # R2 deletion failed (transient error, credential issue, or object already gone).
        # Log the orphaned key for manual cleanup but don't block the user — removing
        # the DB record is what matters for library state.
        logger.error(
            "R2 delete failed for document_id=%s key=%s (proceeding with DB delete): %s",
            doc.id, doc.storage_key, exc,
        )

    db.delete(doc)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)

@router.get("/{document_id}/summary", response_model=DocumentSummaryResponse)
def get_document_summary(
    document_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DocumentSummaryResponse:
    """
    Return the cached AI summary for a ready document.
    Returns 404 if the document doesn't exist or the summary hasn't been
    generated yet (document still processing, or summarization failed).
    """
    doc = (
        db.query(Document)
        .filter(
            Document.id == document_id,
            Document.user_id == current_user.id,
            Document.status == DocumentStatus.ready,
        )
        .first()
    )
    if not doc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found.",
        )

    summary = (
        db.query(DocumentSummary)
        .filter(DocumentSummary.document_id == document_id)
        .first()
    )
    if not summary:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Summary not available yet.",
        )

    return DocumentSummaryResponse.model_validate(summary)


@router.get("/{document_id}/citation", response_model=CitationResponse)
def get_citation(
    document_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CitationResponse:
    """Return the auto-extracted (or user-edited) citation metadata for a document."""
    doc = (
        db.query(Document)
        .filter(Document.id == document_id, Document.user_id == current_user.id)
        .first()
    )
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")

    citation = (
        db.query(DocumentCitation)
        .filter(DocumentCitation.document_id == document_id)
        .first()
    )
    if not citation:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Citation metadata not available yet.")

    return CitationResponse.model_validate(citation)


@router.patch("/{document_id}/citation", response_model=CitationResponse)
def update_citation(
    document_id: int,
    body: CitationUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CitationResponse:
    """Update citation metadata fields. Only provided fields are changed."""
    doc = (
        db.query(Document)
        .filter(Document.id == document_id, Document.user_id == current_user.id)
        .first()
    )
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")

    citation = (
        db.query(DocumentCitation)
        .filter(DocumentCitation.document_id == document_id)
        .first()
    )
    if not citation:
        citation = DocumentCitation(document_id=document_id, source="manual")
        db.add(citation)

    for field, value in body.model_dump(exclude_none=True).items():
        setattr(citation, field, value or None)

    citation.source = "manual"
    db.commit()
    db.refresh(citation)
    return CitationResponse.model_validate(citation)


@router.get("/{document_id}/related-papers", response_model=List[RelatedPaperResponse])
async def get_related_papers(
    document_id: int,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> List[RelatedPaperResponse]:
    """
    Discover papers related to an uploaded document via Semantic Scholar.

    Returns references, citations, and recommendations fetched in parallel and
    cached per (title, DOI) for 30 minutes. Open-access papers are sorted first.
    """
    from app.processing.paper_discovery import fetch_related_papers

    doc = (
        db.query(Document)
        .filter(
            Document.id == document_id,
            Document.user_id == current_user.id,
            Document.status == DocumentStatus.ready,
        )
        .first()
    )
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")

    citation = (
        db.query(DocumentCitation)
        .filter(DocumentCitation.document_id == document_id)
        .first()
    )
    title = citation.title if citation else None
    doi = citation.doi if citation else None

    if not title and not doi:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Citation metadata (title or DOI) not yet available for this document.",
        )

    redis = getattr(request.app.state, "redis", None)
    papers = await fetch_related_papers(title, doi, redis=redis)
    return [
        RelatedPaperResponse(
            paper_id=p.paper_id,
            title=p.title,
            authors=p.authors,
            year=p.year,
            abstract=p.abstract,
            citation_count=p.citation_count,
            open_access_url=p.open_access_url,
            doi=p.doi,
            arxiv_id=p.arxiv_id,
            relation=p.relation,
        )
        for p in papers
    ]


@router.get("/{document_id}/sections", response_model=List[DocumentSectionResponse])
def get_document_sections(
    document_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> List[DocumentSectionResponse]:
    """
    Return all chapter/section summaries for a ready document, ordered by position.

    Each section includes the AI-generated summary. If summarization failed for a
    specific section, that section's summary field will be null.
    """
    doc = (
        db.query(Document)
        .filter(
            Document.id == document_id,
            Document.user_id == current_user.id,
            Document.status == DocumentStatus.ready,
        )
        .first()
    )
    if not doc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found.",
        )

    sections = (
        db.query(DocumentSection)
        .filter(DocumentSection.document_id == document_id)
        .order_by(DocumentSection.section_index)
        .all()
    )
    return [DocumentSectionResponse.model_validate(s) for s in sections]
