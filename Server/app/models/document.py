import enum
from datetime import datetime
from typing import Optional

from sqlalchemy import String, Integer, BigInteger, Enum, ForeignKey, Index, func
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.types import DateTime

from app.db.base import Base


class DocumentStatus(str, enum.Enum):
    pending = "pending"       # received, not yet scanned/stored
    processing = "processing" # scan in progress
    ready = "ready"           # stored and available
    failed = "failed"         # rejected (virus, parse error, etc.)


class Document(Base):
    __tablename__ = "documents"
    __table_args__ = (
        Index("ix_documents_user_id_status", "user_id", "status"),
    )

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )

    # Original filename as submitted by the user (display only — not used for storage)
    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)

    # MIME type confirmed via magic bytes
    mime_type: Mapped[str] = mapped_column(String(100), nullable=False)

    # File size in bytes
    size_bytes: Mapped[int] = mapped_column(BigInteger, nullable=False)

    # SHA-256 hex digest of raw file bytes — used for per-user dedup
    content_hash: Mapped[str] = mapped_column(String(64), nullable=False, index=True)

    # Key used to address the object in R2 (e.g. "uploads/{user_id}/{uuid}.pdf")
    storage_key: Mapped[str] = mapped_column(String(512), nullable=False, unique=True)

    status: Mapped[DocumentStatus] = mapped_column(
        Enum(DocumentStatus, name="documentstatus"),
        nullable=False,
        default=DocumentStatus.pending,
        index=True,
    )

    # Human-readable reason when status = failed
    failure_reason: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=True,
    )

    # Relationships
    user = relationship("User", back_populates="documents")
    chunks = relationship("DocumentChunk", back_populates="document", cascade="all, delete-orphan")
    summary = relationship("DocumentSummary", back_populates="document", uselist=False, cascade="all, delete-orphan")
    sections = relationship("DocumentSection", back_populates="document", cascade="all, delete-orphan", order_by="DocumentSection.section_index")
    citation = relationship("DocumentCitation", back_populates="document", uselist=False, cascade="all, delete-orphan")

    def __repr__(self) -> str:
        return (
            f"<Document(id={self.id}, user_id={self.user_id}, "
            f"filename='{self.original_filename}', status='{self.status}')>"
        )
