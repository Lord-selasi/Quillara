from __future__ import annotations

from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, Field

from app.models.chat import ChatMode, MessageRole


class CreateSessionRequest(BaseModel):
    title: Optional[str] = None
    mode: ChatMode = ChatMode.chat
    document_ids: List[int] = Field(..., min_length=1, max_length=20)


class UpdateSessionRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=120)


class MessageResponse(BaseModel):
    id: int
    role: MessageRole
    content: str
    created_at: datetime

    model_config = {"from_attributes": True}


class SessionResponse(BaseModel):
    id: int
    title: str
    mode: ChatMode
    document_ids: List[int]
    created_at: datetime
    updated_at: datetime
    message_count: int = 0

    model_config = {"from_attributes": True}


class SessionDetailResponse(SessionResponse):
    messages: List[MessageResponse] = []
    has_more: bool = False
    total_message_count: int = 0


class SendMessageRequest(BaseModel):
    content: str = Field(..., min_length=1, max_length=8000)
