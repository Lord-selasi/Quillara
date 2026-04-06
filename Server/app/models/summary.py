from datetime import datetime
from sqlalchemy import Integer, Text, String, ForeignKey, func
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.types import DateTime

from app.db.base import Base


class DocumentSummary(Base):
    """One row per document; acts as an LLM summary cache."""
    __tablename__ = "document_summaries"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    document_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("documents.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
        index=True,
    )
    summary: Mapped[str] = mapped_column(Text, nullable=False)
    # The model that generated this summary — lets us invalidate and regenerate
    # if we switch models later without losing the cached record structure.
    model: Mapped[str] = mapped_column(String(100), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    document = relationship("Document", back_populates="summary")

    def __repr__(self) -> str:
        return f"<DocumentSummary(id={self.id}, document_id={self.document_id})>"
