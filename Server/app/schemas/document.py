from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict

from app.models.document import DocumentStatus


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
