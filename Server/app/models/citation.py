from datetime import datetime

from sqlalchemy import String, Integer, ForeignKey, func
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.types import DateTime
from typing import Optional

from app.db.base import Base


class DocumentCitation(Base):
    __tablename__ = "document_citations"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    document_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("documents.id", ondelete="CASCADE"), nullable=False, unique=True, index=True
    )

    authors: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)
    title: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)
    year: Mapped[Optional[str]] = mapped_column(String(4), nullable=True)
    institution: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    thesis_type: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    doi: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    url: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)

    # "extracted" = populated by the processing pipeline; "manual" = user edited
    source: Mapped[str] = mapped_column(String(20), nullable=False, default="extracted")

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    document = relationship("Document", back_populates="citation")
