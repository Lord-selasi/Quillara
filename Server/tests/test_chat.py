"""
Tests for chat endpoints:
  POST   /api/v1/chat/sessions
  GET    /api/v1/chat/sessions
  GET    /api/v1/chat/sessions/{id}
  PATCH  /api/v1/chat/sessions/{id}
  DELETE /api/v1/chat/sessions/{id}
  POST   /api/v1/chat/sessions/{id}/messages

External dependencies (Anthropic, pgvector retrieve_chunks) are patched.
Documents are inserted directly via the test DB session to avoid coupling
these tests to the upload pipeline.
"""
import json
import uuid
from contextlib import asynccontextmanager, contextmanager
from unittest.mock import MagicMock, patch

import pytest

from tests.conftest import TestingSessionLocal, unique_user

URL = "/api/v1/chat/sessions"


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _register_and_login(client) -> tuple[dict, int]:
    """Register a fresh user, return (auth_headers, user_id)."""
    from app.core.security import create_access_token
    from datetime import timedelta

    data = unique_user()
    client.post("/api/v1/auth/register", json=data)
    user_id = _get_user_id(data["username"])
    token = create_access_token(
        data={"sub": str(user_id), "username": data["username"]},
        expires_delta=timedelta(minutes=60),
    )
    return {"Authorization": f"Bearer {token}"}, user_id


def _get_user_id(username: str) -> int:
    db = TestingSessionLocal()
    try:
        from app.models.user import User
        return db.query(User).filter(User.username == username).first().id
    finally:
        db.close()


def _create_ready_doc(user_id: int, filename: str = "paper.pdf") -> int:
    """Insert a ready document directly — bypasses upload pipeline."""
    from app.models.document import Document, DocumentStatus
    db = TestingSessionLocal()
    try:
        doc = Document(
            user_id=user_id,
            original_filename=filename,
            mime_type="application/pdf",
            size_bytes=1024,
            content_hash=uuid.uuid4().hex,
            storage_key=f"test/{user_id}/{filename}",
            status=DocumentStatus.ready,
        )
        db.add(doc)
        db.commit()
        db.refresh(doc)
        return doc.id
    finally:
        db.close()


def _create_processing_doc(user_id: int) -> int:
    from app.models.document import Document, DocumentStatus
    db = TestingSessionLocal()
    try:
        doc = Document(
            user_id=user_id,
            original_filename="pending.pdf",
            mime_type="application/pdf",
            size_bytes=512,
            content_hash=uuid.uuid4().hex,
            storage_key=f"test/{user_id}/pending.pdf",
            status=DocumentStatus.processing,
        )
        db.add(doc)
        db.commit()
        db.refresh(doc)
        return doc.id
    finally:
        db.close()


def _get_session_messages(session_id: int) -> list:
    """Read messages for a session directly from the DB."""
    from app.models.chat import ChatMessage
    db = TestingSessionLocal()
    try:
        return (
            db.query(ChatMessage)
            .filter(ChatMessage.session_id == session_id)
            .order_by(ChatMessage.created_at)
            .all()
        )
    finally:
        db.close()


def parse_sse(body: str) -> list[dict]:
    """Extract all data payloads from an SSE response body."""
    events = []
    for line in body.split("\n"):
        if line.startswith("data: "):
            try:
                events.append(json.loads(line[6:]))
            except json.JSONDecodeError:
                pass
    return events


# ---------------------------------------------------------------------------
# Anthropic mock factories
# ---------------------------------------------------------------------------

def _fake_client(tokens=("Hello", " world")):
    """Mock AsyncAnthropic that yields the given tokens then stops."""
    @asynccontextmanager
    async def _stream(*_args, **_kwargs):
        async def _text():
            for t in tokens:
                yield t

        class _S:
            @property
            def text_stream(self):
                return _text()

        yield _S()

    c = MagicMock()
    c.messages.stream = _stream
    return c


def _fake_client_api_error():
    """Mock AsyncAnthropic that raises anthropic.APIConnectionError."""
    @asynccontextmanager
    async def _stream(*_args, **_kwargs):
        import anthropic
        raise anthropic.APIConnectionError(request=MagicMock())
        yield  # noqa: unreachable — required to make this a generator

    c = MagicMock()
    c.messages.stream = _stream
    return c


def _fake_client_unexpected_error():
    """Mock AsyncAnthropic that raises a non-Anthropic exception."""
    @asynccontextmanager
    async def _stream(*_args, **_kwargs):
        raise RuntimeError("unexpected crash")
        yield  # noqa

    c = MagicMock()
    c.messages.stream = _stream
    return c


@contextmanager
def _mock_stream(tokens=("Hello", " world")):
    """Patch both Anthropic client and pgvector retrieve_chunks."""
    with (
        patch("app.api.v1.chat._get_client", return_value=_fake_client(tokens)),
        patch("app.api.v1.chat.retrieve_chunks", return_value=[]),
    ):
        yield


# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------

@pytest.fixture(scope="class")
def chat_user(client):
    """User with two ready documents scoped to the test class."""
    from app.core.security import create_access_token
    from datetime import timedelta

    data = unique_user()
    client.post("/api/v1/auth/register", json=data)
    user_id = _get_user_id(data["username"])
    token = create_access_token(
        data={"sub": str(user_id), "username": data["username"]},
        expires_delta=timedelta(minutes=60),
    )
    headers = {"Authorization": f"Bearer {token}"}
    doc1 = _create_ready_doc(user_id, "paper_a.pdf")
    doc2 = _create_ready_doc(user_id, "paper_b.pdf")
    return {
        "client": client,
        "headers": headers,
        "user_id": user_id,
        "doc1": doc1,
        "doc2": doc2,
    }


# ---------------------------------------------------------------------------
# POST /chat/sessions
# ---------------------------------------------------------------------------

class TestCreateSession:
    def test_success_chat_mode(self, chat_user):
        c, h, doc1 = chat_user["client"], chat_user["headers"], chat_user["doc1"]
        res = c.post(URL, json={"mode": "chat", "document_ids": [doc1]}, headers=h)
        assert res.status_code == 201
        body = res.json()
        assert body["mode"] == "chat"
        assert body["document_ids"] == [doc1]
        assert body["title"] == "New Chat"
        assert body["message_count"] == 0

    def test_success_gap_analysis_mode(self, chat_user):
        c, h, doc1 = chat_user["client"], chat_user["headers"], chat_user["doc1"]
        res = c.post(URL, json={"mode": "gap_analysis", "document_ids": [doc1]}, headers=h)
        assert res.status_code == 201
        assert res.json()["mode"] == "gap_analysis"

    def test_success_research_mode(self, chat_user):
        c, h, doc1 = chat_user["client"], chat_user["headers"], chat_user["doc1"]
        res = c.post(URL, json={"mode": "research", "document_ids": [doc1]}, headers=h)
        assert res.status_code == 201
        assert res.json()["mode"] == "research"

    def test_success_multiple_documents(self, chat_user):
        c, h = chat_user["client"], chat_user["headers"]
        doc1, doc2 = chat_user["doc1"], chat_user["doc2"]
        res = c.post(URL, json={"mode": "chat", "document_ids": [doc1, doc2]}, headers=h)
        assert res.status_code == 201
        assert set(res.json()["document_ids"]) == {doc1, doc2}

    def test_custom_title_stored(self, chat_user):
        c, h, doc1 = chat_user["client"], chat_user["headers"], chat_user["doc1"]
        res = c.post(
            URL,
            json={"mode": "chat", "document_ids": [doc1], "title": "My ResNet study"},
            headers=h,
        )
        assert res.status_code == 201
        assert res.json()["title"] == "My ResNet study"

    def test_title_whitespace_trimmed(self, chat_user):
        c, h, doc1 = chat_user["client"], chat_user["headers"], chat_user["doc1"]
        res = c.post(
            URL,
            json={"mode": "chat", "document_ids": [doc1], "title": "  spaces  "},
            headers=h,
        )
        assert res.status_code == 201
        assert res.json()["title"] == "spaces"

    def test_requires_auth(self, chat_user):
        c, doc1 = chat_user["client"], chat_user["doc1"]
        res = c.post(URL, json={"mode": "chat", "document_ids": [doc1]})
        assert res.status_code == 401

    def test_empty_document_ids_rejected(self, chat_user):
        c, h = chat_user["client"], chat_user["headers"]
        res = c.post(URL, json={"mode": "chat", "document_ids": []}, headers=h)
        assert res.status_code == 422

    def test_unowned_document_rejected(self, client, chat_user):
        """A document belonging to another user must be rejected with 403."""
        h, user_id = _register_and_login(client)
        other_doc = _create_ready_doc(user_id, "other.pdf")

        c, h_owner = chat_user["client"], chat_user["headers"]
        res = c.post(URL, json={"mode": "chat", "document_ids": [other_doc]}, headers=h_owner)
        assert res.status_code == 403

    def test_non_ready_document_rejected(self, chat_user):
        """A document still in 'processing' must not be allowed in a session."""
        c, h = chat_user["client"], chat_user["headers"]
        proc_doc = _create_processing_doc(chat_user["user_id"])
        res = c.post(URL, json={"mode": "chat", "document_ids": [proc_doc]}, headers=h)
        assert res.status_code == 403

    def test_nonexistent_document_rejected(self, chat_user):
        c, h = chat_user["client"], chat_user["headers"]
        res = c.post(URL, json={"mode": "chat", "document_ids": [999999]}, headers=h)
        assert res.status_code == 403

    def test_response_shape(self, chat_user):
        c, h, doc1 = chat_user["client"], chat_user["headers"], chat_user["doc1"]
        res = c.post(URL, json={"mode": "chat", "document_ids": [doc1]}, headers=h)
        body = res.json()
        for field in ("id", "title", "mode", "document_ids", "created_at", "updated_at", "message_count"):
            assert field in body, f"missing field: {field}"


# ---------------------------------------------------------------------------
# GET /chat/sessions
# ---------------------------------------------------------------------------

class TestListSessions:
    def test_requires_auth(self, chat_user):
        res = chat_user["client"].get(URL)
        assert res.status_code == 401

    def test_empty_for_new_user(self, client):
        h, _ = _register_and_login(client)
        res = client.get(URL, headers=h)
        assert res.status_code == 200
        assert res.json() == []

    def test_returns_own_sessions(self, chat_user):
        c, h, doc1 = chat_user["client"], chat_user["headers"], chat_user["doc1"]
        c.post(URL, json={"mode": "chat", "document_ids": [doc1], "title": "listed"}, headers=h)
        res = c.get(URL, headers=h)
        assert res.status_code == 200
        titles = [s["title"] for s in res.json()]
        assert "listed" in titles

    def test_excludes_other_users_sessions(self, client, chat_user):
        c, h, doc1 = chat_user["client"], chat_user["headers"], chat_user["doc1"]
        c.post(URL, json={"mode": "chat", "document_ids": [doc1], "title": "private"}, headers=h)

        h2, _ = _register_and_login(client)
        res = client.get(URL, headers=h2)
        titles = [s["title"] for s in res.json()]
        assert "private" not in titles

    def test_message_count_field_present(self, chat_user):
        c, h, doc1 = chat_user["client"], chat_user["headers"], chat_user["doc1"]
        c.post(URL, json={"mode": "chat", "document_ids": [doc1]}, headers=h)
        res = c.get(URL, headers=h)
        assert res.status_code == 200
        for s in res.json():
            assert "message_count" in s


# ---------------------------------------------------------------------------
# GET /chat/sessions/{id}
# ---------------------------------------------------------------------------

class TestGetSession:
    @pytest.fixture(scope="class")
    def session(self, chat_user):
        c, h, doc1 = chat_user["client"], chat_user["headers"], chat_user["doc1"]
        res = c.post(URL, json={"mode": "chat", "document_ids": [doc1]}, headers=h)
        return res.json()

    def test_returns_session_with_messages_list(self, chat_user, session):
        c, h = chat_user["client"], chat_user["headers"]
        res = c.get(f"{URL}/{session['id']}", headers=h)
        assert res.status_code == 200
        body = res.json()
        assert body["id"] == session["id"]
        assert "messages" in body
        assert isinstance(body["messages"], list)

    def test_requires_auth(self, chat_user, session):
        res = chat_user["client"].get(f"{URL}/{session['id']}")
        assert res.status_code == 401

    def test_not_found_returns_404(self, chat_user):
        c, h = chat_user["client"], chat_user["headers"]
        res = c.get(f"{URL}/999999", headers=h)
        assert res.status_code == 404

    def test_wrong_user_returns_404(self, client, session):
        h2, _ = _register_and_login(client)
        res = client.get(f"{URL}/{session['id']}", headers=h2)
        assert res.status_code == 404

    def test_response_includes_all_fields(self, chat_user, session):
        c, h = chat_user["client"], chat_user["headers"]
        body = c.get(f"{URL}/{session['id']}", headers=h).json()
        for field in ("id", "title", "mode", "document_ids", "created_at", "updated_at", "messages"):
            assert field in body


# ---------------------------------------------------------------------------
# PATCH /chat/sessions/{id}
# ---------------------------------------------------------------------------

class TestUpdateSession:
    @pytest.fixture(scope="class")
    def session(self, chat_user):
        c, h, doc1 = chat_user["client"], chat_user["headers"], chat_user["doc1"]
        return c.post(URL, json={"mode": "chat", "document_ids": [doc1]}, headers=h).json()

    def test_update_title(self, chat_user, session):
        c, h = chat_user["client"], chat_user["headers"]
        res = c.patch(f"{URL}/{session['id']}", json={"title": "Updated title"}, headers=h)
        assert res.status_code == 200
        assert res.json()["title"] == "Updated title"

    def test_title_whitespace_trimmed(self, chat_user, session):
        c, h = chat_user["client"], chat_user["headers"]
        res = c.patch(f"{URL}/{session['id']}", json={"title": "  trimmed  "}, headers=h)
        assert res.status_code == 200
        assert res.json()["title"] == "trimmed"

    def test_empty_title_rejected(self, chat_user, session):
        c, h = chat_user["client"], chat_user["headers"]
        res = c.patch(f"{URL}/{session['id']}", json={"title": ""}, headers=h)
        assert res.status_code == 422

    def test_title_over_limit_rejected(self, chat_user, session):
        c, h = chat_user["client"], chat_user["headers"]
        res = c.patch(f"{URL}/{session['id']}", json={"title": "x" * 121}, headers=h)
        assert res.status_code == 422

    def test_wrong_user_returns_404(self, client, session):
        h2, _ = _register_and_login(client)
        res = client.patch(f"{URL}/{session['id']}", json={"title": "hack"}, headers=h2)
        assert res.status_code == 404

    def test_nonexistent_session_returns_404(self, chat_user):
        c, h = chat_user["client"], chat_user["headers"]
        res = c.patch(f"{URL}/999999", json={"title": "x"}, headers=h)
        assert res.status_code == 404


# ---------------------------------------------------------------------------
# DELETE /chat/sessions/{id}
# ---------------------------------------------------------------------------

class TestDeleteSession:
    def _new_session(self, chat_user) -> dict:
        c, h, doc1 = chat_user["client"], chat_user["headers"], chat_user["doc1"]
        return c.post(URL, json={"mode": "chat", "document_ids": [doc1]}, headers=h).json()

    def test_delete_returns_204(self, chat_user):
        c, h = chat_user["client"], chat_user["headers"]
        sid = self._new_session(chat_user)["id"]
        assert c.delete(f"{URL}/{sid}", headers=h).status_code == 204

    def test_delete_removes_from_list(self, chat_user):
        c, h = chat_user["client"], chat_user["headers"]
        sid = self._new_session(chat_user)["id"]
        c.delete(f"{URL}/{sid}", headers=h)
        ids = [s["id"] for s in c.get(URL, headers=h).json()]
        assert sid not in ids

    def test_deleted_session_returns_404(self, chat_user):
        c, h = chat_user["client"], chat_user["headers"]
        sid = self._new_session(chat_user)["id"]
        c.delete(f"{URL}/{sid}", headers=h)
        assert c.get(f"{URL}/{sid}", headers=h).status_code == 404

    def test_requires_auth(self, chat_user):
        c = chat_user["client"]
        sid = self._new_session(chat_user)["id"]
        assert c.delete(f"{URL}/{sid}").status_code == 401

    def test_nonexistent_returns_404(self, chat_user):
        c, h = chat_user["client"], chat_user["headers"]
        assert c.delete(f"{URL}/999999", headers=h).status_code == 404

    def test_wrong_user_returns_404(self, client, chat_user):
        h2, _ = _register_and_login(client)
        sid = self._new_session(chat_user)["id"]
        assert client.delete(f"{URL}/{sid}", headers=h2).status_code == 404

    def test_cascade_deletes_messages(self, chat_user):
        """Deleting a session must remove all its messages."""
        c, h, doc1 = chat_user["client"], chat_user["headers"], chat_user["doc1"]
        sid = c.post(URL, json={"mode": "chat", "document_ids": [doc1]}, headers=h).json()["id"]

        with _mock_stream():
            c.post(f"{URL}/{sid}/messages", json={"content": "hi"}, headers=h)

        assert len(_get_session_messages(sid)) > 0
        c.delete(f"{URL}/{sid}", headers=h)
        assert len(_get_session_messages(sid)) == 0


# ---------------------------------------------------------------------------
# POST /chat/sessions/{id}/messages  (SSE streaming)
# ---------------------------------------------------------------------------

class TestSendMessage:
    @pytest.fixture(scope="class")
    def session(self, chat_user):
        c, h, doc1 = chat_user["client"], chat_user["headers"], chat_user["doc1"]
        return c.post(URL, json={"mode": "chat", "document_ids": [doc1]}, headers=h).json()

    def test_streams_delta_events(self, chat_user, session):
        c, h = chat_user["client"], chat_user["headers"]
        with _mock_stream(("Hello", " world")):
            res = c.post(f"{URL}/{session['id']}/messages", json={"content": "What is this?"}, headers=h)
        assert res.status_code == 200
        assert "text/event-stream" in res.headers["content-type"]
        events = parse_sse(res.text)
        deltas = [e for e in events if e["type"] == "delta"]
        assert len(deltas) >= 1
        assert all("content" in e for e in deltas)

    def test_done_event_contains_message_id(self, chat_user, session):
        c, h = chat_user["client"], chat_user["headers"]
        with _mock_stream():
            res = c.post(f"{URL}/{session['id']}/messages", json={"content": "Question"}, headers=h)
        events = parse_sse(res.text)
        done = [e for e in events if e["type"] == "done"]
        assert len(done) == 1
        assert isinstance(done[0]["message_id"], int)

    def test_full_response_content_matches_tokens(self, chat_user, session):
        """Concatenated delta tokens must equal the persisted assistant message."""
        c, h = chat_user["client"], chat_user["headers"]
        tokens = ("Deep ", "learning ", "is ", "fascinating.")
        with _mock_stream(tokens):
            res = c.post(f"{URL}/{session['id']}/messages", json={"content": "Tell me something"}, headers=h)

        events = parse_sse(res.text)
        streamed = "".join(e["content"] for e in events if e["type"] == "delta")
        assert streamed == "".join(tokens)

    def test_persists_user_message(self, chat_user, session):
        c, h = chat_user["client"], chat_user["headers"]
        user_content = f"unique-{uuid.uuid4().hex}"
        with _mock_stream():
            c.post(f"{URL}/{session['id']}/messages", json={"content": user_content}, headers=h)

        msgs = _get_session_messages(session["id"])
        user_msgs = [m for m in msgs if m.role.value == "user" and m.content == user_content]
        assert len(user_msgs) == 1

    def test_persists_assistant_message(self, chat_user, session):
        c, h = chat_user["client"], chat_user["headers"]
        tokens = ("Stored ", "response.")
        with _mock_stream(tokens):
            res = c.post(f"{URL}/{session['id']}/messages", json={"content": "Save this"}, headers=h)

        done = next(e for e in parse_sse(res.text) if e["type"] == "done")
        msgs = _get_session_messages(session["id"])
        assistant_msg = next(m for m in msgs if m.id == done["message_id"])
        assert assistant_msg.content == "Stored response."
        assert assistant_msg.role.value == "assistant"

    def test_session_has_two_messages_after_exchange(self, client, chat_user):
        """A fresh session must have exactly one user + one assistant message after one round."""
        h, uid = _register_and_login(client)
        doc = _create_ready_doc(uid, "fresh.pdf")
        sid = client.post(URL, json={"mode": "chat", "document_ids": [doc]}, headers=h).json()["id"]

        with _mock_stream():
            client.post(f"{URL}/{sid}/messages", json={"content": "Hello"}, headers=h)

        detail = client.get(f"{URL}/{sid}", headers=h).json()
        assert detail["message_count"] == 2
        roles = [m["role"] for m in detail["messages"]]
        assert roles == ["user", "assistant"]

    def test_requires_auth(self, chat_user, session):
        c = chat_user["client"]
        res = c.post(f"{URL}/{session['id']}/messages", json={"content": "hi"})
        assert res.status_code == 401

    def test_session_not_found_returns_404(self, chat_user):
        c, h = chat_user["client"], chat_user["headers"]
        with _mock_stream():
            res = c.post(f"{URL}/999999/messages", json={"content": "hi"}, headers=h)
        assert res.status_code == 404

    def test_wrong_user_session_returns_404(self, client, session):
        h2, _ = _register_and_login(client)
        with _mock_stream():
            res = client.post(f"{URL}/{session['id']}/messages", json={"content": "hi"}, headers=h2)
        assert res.status_code == 404

    def test_empty_content_rejected(self, chat_user, session):
        c, h = chat_user["client"], chat_user["headers"]
        res = c.post(f"{URL}/{session['id']}/messages", json={"content": ""}, headers=h)
        assert res.status_code == 422

    def test_content_too_long_rejected(self, chat_user, session):
        c, h = chat_user["client"], chat_user["headers"]
        res = c.post(
            f"{URL}/{session['id']}/messages",
            json={"content": "x" * 8001},
            headers=h,
        )
        assert res.status_code == 422

    def test_anthropic_api_error_yields_error_event(self, chat_user, session):
        c, h = chat_user["client"], chat_user["headers"]
        with (
            patch("app.api.v1.chat._get_client", return_value=_fake_client_api_error()),
            patch("app.api.v1.chat.retrieve_chunks", return_value=[]),
        ):
            res = c.post(f"{URL}/{session['id']}/messages", json={"content": "cause error"}, headers=h)

        assert res.status_code == 200
        events = parse_sse(res.text)
        error_events = [e for e in events if e["type"] == "error"]
        assert len(error_events) == 1
        assert "message" in error_events[0]

    def test_unexpected_error_yields_error_event(self, chat_user, session):
        c, h = chat_user["client"], chat_user["headers"]
        with (
            patch("app.api.v1.chat._get_client", return_value=_fake_client_unexpected_error()),
            patch("app.api.v1.chat.retrieve_chunks", return_value=[]),
        ):
            res = c.post(f"{URL}/{session['id']}/messages", json={"content": "crash"}, headers=h)

        events = parse_sse(res.text)
        assert any(e["type"] == "error" for e in events)

    def test_gap_analysis_mode_uses_section_summaries(self, client, chat_user):
        """Gap analysis sessions build context from section summaries, not RAG chunks."""
        h, uid = _register_and_login(client)
        doc = _create_ready_doc(uid, "gap.pdf")
        sid = client.post(
            URL,
            json={"mode": "gap_analysis", "document_ids": [doc]},
            headers=h,
        ).json()["id"]

        # retrieve_chunks must NOT be called for gap_analysis mode
        with (
            patch("app.api.v1.chat._get_client", return_value=_fake_client()) as _,
            patch("app.api.v1.chat.retrieve_chunks") as mock_retrieve,
        ):
            res = client.post(f"{URL}/{sid}/messages", json={"content": "Find gaps"}, headers=h)

        assert res.status_code == 200
        mock_retrieve.assert_not_called()
