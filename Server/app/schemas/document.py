from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, ConfigDict

from app.models.document import DocumentStatus


class CitationResponse(BaseModel):
    document_id: int
    authors: Optional[str]
    title: Optional[str]
    year: Optional[str]
    institution: Optional[str]
    thesis_type: Optional[str]
    doi: Optional[str]
    url: Optional[str]
    source: str

    model_config = ConfigDict(from_attributes=True)


class CitationUpdate(BaseModel):
    authors: Optional[str] = None
    title: Optional[str] = None
    year: Optional[str] = None
    institution: Optional[str] = None
    thesis_type: Optional[str] = None
    doi: Optional[str] = None
    url: Optional[str] = None


class DocumentResponse(BaseModel):
    id: int
    original_filename: str
    mime_type: str
    size_bytes: int
    status: DocumentStatus
    failure_reason: Optional[str]
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class DocumentDetailResponse(DocumentResponse):
    """Includes the presigned download URL — generated per request, not stored."""
    download_url: str


class DocumentSummaryResponse(BaseModel):
    document_id: int
    summary: str
    model: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class DocumentSectionResponse(BaseModel):
    id: int
    document_id: int
    section_index: int
    title: str
    summary: Optional[str]
    model: Optional[str]
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class UploadResponse(BaseModel):
    message: str
    document: DocumentResponse


class RelatedPaperResponse(BaseModel):
    paper_id: str
    title: str
    authors: List[str]
    year: Optional[int]
    abstract: Optional[str]
    citation_count: int
    open_access_url: Optional[str]
    doi: Optional[str]
    arxiv_id: Optional[str]
    relation: str  # 'reference' | 'citation' | 'recommendation'
