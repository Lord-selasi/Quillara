from __future__ import annotations

import enum
import json as _json
from datetime import datetime

from sqlalchemy import DateTime, Enum, ForeignKey, Integer, Text, TypeDecorator, func
from sqlalchemy.dialects.postgresql import ARRAY as _PG_ARRAY
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class _IntList(TypeDecorator):
    """
    List[int] stored as ARRAY(Integer) on PostgreSQL, JSON text on SQLite.
    Keeps tests (SQLite) and production (PostgreSQL) on the same model.
    """
    impl = Text
    cache_ok = True

    def load_dialect_impl(self, dialect):
        if dialect.name == "postgresql":
            return dialect.type_descriptor(_PG_ARRAY(Integer))
        return dialect.type_descriptor(Text())

    def process_bind_param(self, value, dialect):
        if dialect.name == "postgresql":
            return value if value is not None else []
        return _json.dumps(value or [])

    def process_result_value(self, value, dialect):
        if dialect.name == "postgresql":
            return value if value is not None else []
        if value is None:
            return []
        return _json.loads(value)


class ChatMode(str, enum.Enum):
    chat = "chat"
    gap_analysis = "gap_analysis"
    research = "research"


class MessageRole(str, enum.Enum):
    user = "user"
    assistant = "assistant"


class ChatSession(Base):
    __tablename__ = "chat_sessions"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    title: Mapped[str] = mapped_column(Text, nullable=False, default="New Chat")
    mode: Mapped[ChatMode] = mapped_column(
        Enum(ChatMode, name="chat_mode", create_constraint=True), nullable=False, default=ChatMode.chat
    )
    document_ids: Mapped[list[int]] = mapped_column(_IntList, nullable=False, default=list)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )

    user = relationship("User", back_populates="chat_sessions")
    messages: Mapped[list[ChatMessage]] = relationship(
        "ChatMessage", back_populates="session", cascade="all, delete-orphan",
        order_by="ChatMessage.created_at",
    )


class ChatMessage(Base):
    __tablename__ = "chat_messages"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    session_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("chat_sessions.id", ondelete="CASCADE"), nullable=False, index=True
    )
    role: Mapped[MessageRole] = mapped_column(
        Enum(MessageRole, name="message_role", create_constraint=True), nullable=False
    )
    content: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    session = relationship("ChatSession", back_populates="messages")
