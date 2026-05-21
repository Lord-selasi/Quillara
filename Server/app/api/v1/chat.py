"""
AI Research Chat API.

Three modes per session:
  chat          — RAG over selected papers; answers questions with cited context.
  gap_analysis  — Analyses section summaries to surface research gaps and future directions.
  research      — Multi-turn research mentor using RAG + section summaries.
"""
from __future__ import annotations

import json
import logging
from datetime import datetime, timezone
from typing import List, Optional

import anthropic
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import Response, StreamingResponse
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.config import settings
from app.core.security import get_current_user
from app.db.session import SessionLocal, get_db
from app.models.chat import ChatMessage, ChatMode, ChatSession, MessageRole
from app.models.document import Document, DocumentStatus
from app.models.section import DocumentSection
from app.models.user import User
from app.processing.retriever import retrieve_chunks
from app.schemas.chat import (
    CreateSessionRequest,
    MessageResponse,
    SendMessageRequest,
    SessionDetailResponse,
    SessionResponse,
    UpdateSessionRequest,
)

logger = logging.getLogger(__name__)
router = APIRouter()

_FORMATTING_RULES = (
    "\n\nFormatting rules: Write in clear, flowing prose. "
    "Use plain text for most responses. "
    "Only use a markdown list when you are enumerating three or more discrete items that would be awkward as prose. "
    "Never use ## or ### headers — use a short bold label (e.g. **Key finding:**) only when introducing a distinct concept. "
    "Do not bold entire sentences or use bold for emphasis — reserve it for labels only. "
    "Never use horizontal rules or block quotes. "
    "Keep responses concise and direct."
)

_SYSTEM_PROMPTS = {
    ChatMode.chat: (
        "You are a research assistant helping a student understand their uploaded academic papers. "
        "Answer questions using ONLY the provided context passages. "
        "If the context does not contain enough information, say so explicitly. "
        "Cite the source document by its filename when referencing specific content."
        + _FORMATTING_RULES
    ),
    ChatMode.gap_analysis: (
        "You are a research advisor analysing a collection of academic papers. "
        "Based on the provided section summaries, identify research gaps, contradictions between papers, "
        "underexplored areas, and promising directions that build on these works. "
        "Be specific — reference actual findings and terminology from the papers. "
        "Do not invent content not present in the summaries."
        + _FORMATTING_RULES
    ),
    ChatMode.research: (
        "You are a research mentor guiding a student through an academic research project. "
        "You help with: refining research questions, selecting methodology, structuring arguments, "
        "reviewing writing, and planning next steps. "
        "You have access to the student's reference papers — draw on them to give grounded advice. "
        "Be rigorous but encouraging. Ask one clarifying question when the student's intent is unclear."
        + _FORMATTING_RULES
    ),
}


def _get_client() -> anthropic.AsyncAnthropic:
    return anthropic.AsyncAnthropic(api_key=settings.ANTHROPIC_API_KEY, timeout=120.0)


def _verify_documents(db: Session, user: User, document_ids: list[int]) -> None:
    """Raise 403 if any document_id doesn't belong to the user or isn't ready."""
    owned = {
        d.id
        for d in db.query(Document.id)
        .filter(
            Document.id.in_(document_ids),
            Document.user_id == user.id,
            Document.status == DocumentStatus.ready,
        )
        .all()
    }
    missing = set(document_ids) - owned
    if missing:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Documents not found or not ready: {sorted(missing)}",
        )


def _build_rag_context(db: Session, document_ids: list[int], query: str) -> str:
    chunks = retrieve_chunks(db, document_ids, query)
    if not chunks:
        return ""
    chunk_doc_ids = list({c.document_id for c in chunks})
    doc_names = {
        d.id: d.original_filename
        for d in db.query(Document).filter(Document.id.in_(chunk_doc_ids)).all()
    }
    parts = []
    for c in chunks:
        name = doc_names.get(c.document_id, f"document_{c.document_id}")
        parts.append(f"[{name}]\n{c.content}")
    return "\n\n---\n\n".join(parts)


def _build_summary_context(db: Session, document_ids: list[int]) -> str:
    sections = (
        db.query(DocumentSection)
        .filter(
            DocumentSection.document_id.in_(document_ids),
            DocumentSection.summary.isnot(None),
        )
        .order_by(DocumentSection.document_id, DocumentSection.section_index)
        .all()
    )
    if not sections:
        return ""

    doc_names = {
        d.id: d.original_filename
        for d in db.query(Document).filter(Document.id.in_(document_ids)).all()
    }

    by_doc: dict[int, list[DocumentSection]] = {}
    for s in sections:
        by_doc.setdefault(s.document_id, []).append(s)

    parts = []
    for doc_id, doc_sections in by_doc.items():
        name = doc_names.get(doc_id, f"document_{doc_id}")
        section_text = "\n".join(
            f"  {s.title}: {s.summary}" for s in doc_sections
        )
        parts.append(f"[{name}]\n{section_text}")

    return "\n\n---\n\n".join(parts)


def _build_context_block(mode: ChatMode, db: Session, document_ids: list[int], query: str) -> str:
    if mode == ChatMode.chat:
        ctx = _build_rag_context(db, document_ids, query)
        return f"<context>\n{ctx}\n</context>" if ctx else ""
    if mode == ChatMode.gap_analysis:
        ctx = _build_summary_context(db, document_ids)
        return f"<paper_summaries>\n{ctx}\n</paper_summaries>" if ctx else ""
    # research: both
    rag = _build_rag_context(db, document_ids, query)
    summaries = _build_summary_context(db, document_ids)
    parts = []
    if summaries:
        parts.append(f"<paper_summaries>\n{summaries}\n</paper_summaries>")
    if rag:
        parts.append(f"<relevant_passages>\n{rag}\n</relevant_passages>")
    return "\n\n".join(parts)


def _history_to_messages(messages: list[ChatMessage]) -> list[dict]:
    return [{"role": m.role.value, "content": m.content} for m in messages]


_TRIAL_LIMITS = {
    ChatMode.gap_analysis: ("gap_sessions_used", 2),
    ChatMode.research: ("mentor_sessions_used", 2),
}


async def _enforce_session_limits(request: Request, user: User, mode: ChatMode) -> None:
    """Raise HTTP 402 if the user has hit a plan or trial gate."""
    if user.plan == "pro":
        return

    if mode in _TRIAL_LIMITS:
        attr, limit = _TRIAL_LIMITS[mode]
        used = getattr(user, attr, 0)
        if used >= limit:
            label = "Gap Analysis" if mode == ChatMode.gap_analysis else "Research Mentor"
            raise HTTPException(
                status_code=status.HTTP_402_PAYMENT_REQUIRED,
                detail=f"trial_exhausted:{mode.value}:{used}:{limit}",
            )
        # Trial quota OK — session will be allowed and counter incremented after creation
        return

    # Regular chat mode — enforce monthly session limit
    redis = getattr(request.app.state, "redis", None)
    if redis:
        now = datetime.now(timezone.utc)
        key = f"chat_sessions:{user.id}:{now.year}:{now.month:02d}"
        try:
            count = await redis.get(key)
            if count and int(count) >= settings.FREE_TIER_CHAT_SESSIONS_PER_MONTH:
                raise HTTPException(
                    status_code=status.HTTP_402_PAYMENT_REQUIRED,
                    detail=(
                        f"Free plan limit of {settings.FREE_TIER_CHAT_SESSIONS_PER_MONTH} "
                        "chat sessions per month reached. Upgrade to Pro for unlimited sessions."
                    ),
                )
        except HTTPException:
            raise
        except Exception:
            pass  # Fail open — Redis unavailable


async def _increment_session_counter(request: Request, user_id: int) -> None:
    redis = getattr(request.app.state, "redis", None)
    if not redis:
        return
    now = datetime.now(timezone.utc)
    key = f"chat_sessions:{user_id}:{now.year}:{now.month:02d}"
    try:
        # TTL covers the rest of this month plus a full extra month as buffer
        import calendar
        days_in_month = calendar.monthrange(now.year, now.month)[1]
        ttl = (days_in_month - now.day + 1) * 86400 + 86400 * 31
        async with redis.pipeline(transaction=True) as pipe:
            pipe.incr(key)
            pipe.expire(key, ttl)
            await pipe.execute()
    except Exception:
        pass  # Fail open


# ---------------------------------------------------------------------------
# Session endpoints
# ---------------------------------------------------------------------------

@router.post("", response_model=SessionResponse, status_code=status.HTTP_201_CREATED)
async def create_session(
    request: Request,
    body: CreateSessionRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SessionResponse:
    await _enforce_session_limits(request, current_user, body.mode)
    _verify_documents(db, current_user, body.document_ids)

    title = (body.title or "New Chat").strip()[:120]
    session = ChatSession(
        user_id=current_user.id,
        title=title,
        mode=body.mode,
        document_ids=body.document_ids,
    )
    db.add(session)

    # Increment the appropriate trial counter for free-tier pro-mode sessions
    if current_user.plan != "pro" and body.mode in _TRIAL_LIMITS:
        attr, _ = _TRIAL_LIMITS[body.mode]
        setattr(current_user, attr, getattr(current_user, attr, 0) + 1)

    db.commit()
    db.refresh(session)

    await _increment_session_counter(request, current_user.id)

    return SessionResponse(
        id=session.id,
        title=session.title,
        mode=session.mode,
        document_ids=session.document_ids,
        created_at=session.created_at,
        updated_at=session.updated_at,
        message_count=0,
    )


@router.get("", response_model=List[SessionResponse])
def list_sessions(
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> List[SessionResponse]:
    results = (
        db.query(ChatSession, func.count(ChatMessage.id).label("msg_count"))
        .outerjoin(ChatMessage, ChatMessage.session_id == ChatSession.id)
        .filter(ChatSession.user_id == current_user.id)
        .group_by(ChatSession.id)
        .order_by(ChatSession.updated_at.desc())
        .limit(limit)
        .offset(offset)
        .all()
    )
    return [
        SessionResponse(
            id=s.id,
            title=s.title,
            mode=s.mode,
            document_ids=s.document_ids,
            created_at=s.created_at,
            updated_at=s.updated_at,
            message_count=count,
        )
        for s, count in results
    ]


_MSG_PAGE = 50


@router.get("/{session_id}", response_model=SessionDetailResponse)
def get_session(
    session_id: int,
    before_id: Optional[int] = Query(default=None, description="Return messages with id < before_id (cursor pagination)"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SessionDetailResponse:
    session = _get_session_or_404(db, session_id, current_user.id)
    total = db.query(func.count(ChatMessage.id)).filter(ChatMessage.session_id == session_id).scalar() or 0
    q = db.query(ChatMessage).filter(ChatMessage.session_id == session_id)
    if before_id is not None:
        q = q.filter(ChatMessage.id < before_id)
    messages = (
        q.order_by(ChatMessage.created_at.desc())
        .limit(_MSG_PAGE + 1)
        .all()
    )
    has_more = len(messages) > _MSG_PAGE
    messages = list(reversed(messages[:_MSG_PAGE]))
    return SessionDetailResponse(
        id=session.id,
        title=session.title,
        mode=session.mode,
        document_ids=session.document_ids,
        created_at=session.created_at,
        updated_at=session.updated_at,
        message_count=len(messages),
        total_message_count=total,
        messages=[MessageResponse.model_validate(m) for m in messages],
        has_more=has_more,
    )


@router.patch("/{session_id}", response_model=SessionResponse)
def update_session(
    session_id: int,
    body: UpdateSessionRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SessionResponse:
    session = _get_session_or_404(db, session_id, current_user.id)
    session.title = body.title.strip()[:120]
    db.commit()
    msg_count = db.query(func.count(ChatMessage.id)).filter(
        ChatMessage.session_id == session.id
    ).scalar() or 0
    return SessionResponse(
        id=session.id,
        title=session.title,
        mode=session.mode,
        document_ids=session.document_ids,
        created_at=session.created_at,
        updated_at=session.updated_at,
        message_count=msg_count,
    )


@router.delete("/{session_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_session(
    session_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    session = _get_session_or_404(db, session_id, current_user.id)
    db.delete(session)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ---------------------------------------------------------------------------
# Streaming message endpoint
# ---------------------------------------------------------------------------

@router.post("/{session_id}/messages")
async def send_message(
    session_id: int,
    body: SendMessageRequest,
    current_user: User = Depends(get_current_user),
    # No Depends(get_db) — session is managed manually so it can be released
    # before streaming starts, preventing pool exhaustion under concurrent streams.
) -> StreamingResponse:
    """
    Send a user message and stream the assistant's response via SSE.

    Event format:
      data: {"type": "delta", "content": "<text>"}
      data: {"type": "done", "message_id": <int>}
      data: {"type": "error", "message": "<text>"}
    """
    _MSG_WARN = 400
    _MSG_HARD_LIMIT = 500

    def _pre_stream_setup():
        # All blocking DB work runs in a threadpool so the event loop is never blocked.
        db = SessionLocal()
        try:
            session = _get_session_or_404(db, session_id, current_user.id)
            msg_count = (
                db.query(func.count(ChatMessage.id))
                .filter(ChatMessage.session_id == session.id)
                .scalar() or 0
            )
            if msg_count >= _MSG_HARD_LIMIT:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail=f"Session has reached the {_MSG_HARD_LIMIT}-message limit. Start a new chat to continue.",
                )
            db.add(ChatMessage(session_id=session.id, role=MessageRole.user, content=body.content))
            db.commit()
            mode = session.mode
            doc_ids = list(session.document_ids)
            history = (
                db.query(ChatMessage)
                .filter(ChatMessage.session_id == session.id)
                .order_by(ChatMessage.created_at.desc())
                .limit(settings.CHAT_HISTORY_LIMIT)
                .all()[::-1]
            )
            context_block = _build_context_block(mode, db, doc_ids, body.content)
            return mode, history, context_block, msg_count + 1  # +1 for the message just added
        finally:
            db.close()  # Release before streaming — one connection per stream, not two

    mode, history, context_block, current_msg_count = await run_in_threadpool(_pre_stream_setup)

    messages_for_llm = _history_to_messages(history)
    if context_block and messages_for_llm:
        messages_for_llm[-1]["content"] = f"{context_block}\n\n{messages_for_llm[-1]['content']}"

    async def event_stream():
        gen_db = SessionLocal()
        full_parts: list[str] = []
        try:
            client = _get_client()
            async with client.messages.stream(
                model=settings.CHAT_MODEL,
                max_tokens=2048,
                system=_SYSTEM_PROMPTS[mode],
                messages=messages_for_llm,
            ) as stream:
                async for text in stream.text_stream:
                    full_parts.append(text)
                    yield f"data: {json.dumps({'type': 'delta', 'content': text})}\n\n"

            full_content = "".join(full_parts)
            now = datetime.now(timezone.utc)
            assistant_msg = ChatMessage(
                session_id=session_id,
                role=MessageRole.assistant,
                content=full_content,
                created_at=now,
            )
            gen_db.add(assistant_msg)
            gen_db.query(ChatSession).filter(ChatSession.id == session_id).update({"updated_at": now})
            gen_db.commit()
            # id is populated after commit — no refresh needed
            yield f"data: {json.dumps({'type': 'done', 'message_id': assistant_msg.id, 'message_count': current_msg_count + 1})}\n\n"

        except anthropic.APIError as exc:
            logger.error("Anthropic API error in session %s: %s", session_id, exc)
            yield f"data: {json.dumps({'type': 'error', 'message': 'AI service error. Please try again.'})}\n\n"
        except Exception as exc:
            logger.exception("Unexpected error in chat stream session %s: %s", session_id, exc)
            yield f"data: {json.dumps({'type': 'error', 'message': 'An unexpected error occurred.'})}\n\n"
        finally:
            gen_db.close()

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


# ---------------------------------------------------------------------------
# Helper
# ---------------------------------------------------------------------------

def _get_session_or_404(db: Session, session_id: int, user_id: int) -> ChatSession:
    session = (
        db.query(ChatSession)
        .filter(ChatSession.id == session_id, ChatSession.user_id == user_id)
        .first()
    )
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chat session not found.")
    return session
