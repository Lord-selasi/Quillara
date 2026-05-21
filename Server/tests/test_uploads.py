"""
Tests for upload endpoints:
  POST   /api/v1/uploads
  GET    /api/v1/uploads
  GET    /api/v1/uploads/{id}
  DELETE /api/v1/uploads/{id}

External dependencies (R2, ClamAV, libmagic, ARQ) are patched so no real
network calls are made. The ARQ pool is mocked globally in conftest.

Background processing notes:
  - Uploads now set status = 'processing' and enqueue an ARQ job.
  - The worker (which sets status → 'ready') never runs in tests.
  - Tests that require a 'ready' document call mark_doc_ready() to simulate
    the worker completing successfully.
"""
import uuid
from contextlib import contextmanager
from unittest.mock import patch

import pytest

from app.core.file_validator import FileValidationError, VirusDetectedError
from app.core.storage import StorageError
from tests.conftest import mark_doc_ready, unique_user

URL = "/api/v1/uploads"
PRESIGNED_URL = "https://r2.test/presigned"


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _file(name="test.pdf", content=b"%PDF-1.4 minimal", mime="application/pdf"):
    return {"file": (name, content, mime)}


def _pdf(name="test.pdf"):
    return _file(name, b"%PDF-1.4 minimal", "application/pdf")


def _txt(name="test.txt"):
    return _file(name, b"Hello, world!", "text/plain")


def _docx(name="test.docx"):
    return _file(
        name,
        b"PK fake docx",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    )


@contextmanager
def mock_services(
    mime="application/pdf",
    hash_val=None,
    presigned_url=PRESIGNED_URL,
):
    """
    Patches all external upload dependencies in one shot.
    hash_val defaults to a unique UUID per call to prevent dedup collisions.
    """
    _hash = hash_val or uuid.uuid4().hex
    with (
        patch("app.api.v1.uploads.validate_and_scan", return_value=mime),
        patch("app.api.v1.uploads.compute_sha256", return_value=_hash),
        patch("app.api.v1.uploads.upload_file"),
        patch("app.api.v1.uploads.generate_presigned_url", return_value=presigned_url),
        patch("app.api.v1.uploads.delete_file"),
    ):
        yield


def _new_user(client) -> dict:
    """Registers a fresh user and returns auth headers."""
    from app.core.security import create_access_token
    from datetime import timedelta
    from tests.conftest import TestingSessionLocal
    from app.models.user import User as UserModel

    data = unique_user()
    client.post("/api/v1/auth/register", json=data)
    db = TestingSessionLocal()
    try:
        user = db.query(UserModel).filter(UserModel.username == data["username"]).first()
        token = create_access_token(
            data={"sub": str(user.id), "username": user.username},
            expires_delta=timedelta(minutes=60),
        )
    finally:
        db.close()
    return {"Authorization": f"Bearer {token}"}


# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------

@pytest.fixture(scope="class")
def upload_user(client):
    """
    Fresh user scoped per test class — prevents document state from leaking
    across test classes.
    """
    headers = _new_user(client)
    return {"client": client, "headers": headers}


# ---------------------------------------------------------------------------
# POST /uploads
# ---------------------------------------------------------------------------

class TestUploadDocument:
    def test_upload_pdf_success(self, upload_user):
        c, h = upload_user["client"], upload_user["headers"]
        with mock_services(mime="application/pdf"):
            res = c.post(URL, files=_pdf(), headers=h)
        assert res.status_code == 201
        body = res.json()
        assert body["document"]["original_filename"] == "test.pdf"
        assert body["document"]["mime_type"] == "application/pdf"
        # Status is 'processing' until the background worker completes
        assert body["document"]["status"] == "processing"
        assert "processing" in body["message"].lower()

    def test_upload_txt_success(self, upload_user):
        c, h = upload_user["client"], upload_user["headers"]
        with mock_services(mime="text/plain"):
            res = c.post(URL, files=_txt(), headers=h)
        assert res.status_code == 201
        assert res.json()["document"]["mime_type"] == "text/plain"
        assert res.json()["document"]["status"] == "processing"

    def test_upload_docx_success(self, upload_user):
        c, h = upload_user["client"], upload_user["headers"]
        mime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        with mock_services(mime=mime):
            res = c.post(URL, files=_docx(), headers=h)
        assert res.status_code == 201
        assert res.json()["document"]["mime_type"] == mime

    def test_upload_requires_auth(self, upload_user):
        c = upload_user["client"]
        with mock_services():
            res = c.post(URL, files=_pdf())
        assert res.status_code == 401

    def test_upload_file_too_large_returns_413(self, upload_user):
        c, h = upload_user["client"], upload_user["headers"]
        with patch("app.api.v1.uploads.settings") as mock_s:
            mock_s.MAX_UPLOAD_SIZE_BYTES = 10
            mock_s.FREE_TIER_UPLOAD_LIMIT = 5
            mock_s.PREMIUM_TIER_UPLOAD_LIMIT = 50
            res = c.post(
                URL,
                files=_file("big.pdf", b"a" * 11, "application/pdf"),
                headers=h,
            )
        assert res.status_code == 413
        assert "maximum" in res.json()["detail"].lower()

    def test_upload_invalid_type_returns_422(self, upload_user):
        c, h = upload_user["client"], upload_user["headers"]
        with (
            patch(
                "app.api.v1.uploads.validate_and_scan",
                side_effect=FileValidationError("File type not allowed."),
            ),
            patch("app.api.v1.uploads.compute_sha256", return_value=uuid.uuid4().hex),
        ):
            res = c.post(
                URL,
                files=_file("evil.exe", b"MZ\x90\x00", "application/octet-stream"),
                headers=h,
            )
        assert res.status_code == 422
        assert "not allowed" in res.json()["detail"].lower()

    def test_upload_virus_detected_returns_422(self, upload_user):
        c, h = upload_user["client"], upload_user["headers"]
        with (
            patch(
                "app.api.v1.uploads.validate_and_scan",
                side_effect=VirusDetectedError("EICAR"),
            ),
            patch("app.api.v1.uploads.compute_sha256", return_value=uuid.uuid4().hex),
        ):
            res = c.post(URL, files=_pdf(), headers=h)
        assert res.status_code == 422
        assert "virus" in res.json()["detail"].lower()

    def test_upload_dedup_returns_existing_record(self, upload_user):
        """
        Uploading an identical file returns the existing document without re-storing.
        Dedup only triggers on 'ready' documents, so we simulate the worker
        completing before the second upload.
        """
        c, h = upload_user["client"], upload_user["headers"]
        fixed_hash = uuid.uuid4().hex

        with mock_services(hash_val=fixed_hash):
            first = c.post(URL, files=_pdf("dup.pdf"), headers=h)
        assert first.status_code == 201
        doc_id = first.json()["document"]["id"]

        # Simulate worker completing
        mark_doc_ready(doc_id)

        with mock_services(hash_val=fixed_hash):
            second = c.post(URL, files=_pdf("dup.pdf"), headers=h)
        assert second.status_code == 201
        assert second.json()["document"]["id"] == doc_id
        assert "already" in second.json()["message"].lower()

    def test_upload_storage_failure_returns_502(self, upload_user):
        """R2 upload failure marks document as failed and returns 502."""
        c, h = upload_user["client"], upload_user["headers"]
        with (
            patch("app.api.v1.uploads.validate_and_scan", return_value="application/pdf"),
            patch("app.api.v1.uploads.compute_sha256", return_value=uuid.uuid4().hex),
            patch("app.api.v1.uploads.upload_file", side_effect=StorageError("R2 down")),
        ):
            res = c.post(URL, files=_pdf(), headers=h)
        assert res.status_code == 502

    def test_upload_response_does_not_expose_storage_key(self, upload_user):
        c, h = upload_user["client"], upload_user["headers"]
        with mock_services():
            res = c.post(URL, files=_pdf(), headers=h)
        assert "storage_key" not in res.json()["document"]

    def test_upload_quota_exceeded_returns_403(self, client):
        """
        Free-tier user is blocked after reaching the 5-document limit.
        Documents must be 'ready' to count toward the quota.
        """
        h = _new_user(client)
        doc_ids = []

        for _ in range(5):
            with mock_services():
                r = client.post(URL, files=_pdf(), headers=h)
            assert r.status_code == 201
            doc_ids.append(r.json()["document"]["id"])

        # Simulate worker completing for all 5 — quota only counts ready docs
        for doc_id in doc_ids:
            mark_doc_ready(doc_id)

        with mock_services():
            res = client.post(URL, files=_pdf(), headers=h)
        assert res.status_code == 403
        assert "quota" in res.json()["detail"].lower()


# ---------------------------------------------------------------------------
# GET /uploads
# ---------------------------------------------------------------------------

class TestListDocuments:
    def test_list_requires_auth(self, client):
        res = client.get(URL)
        assert res.status_code == 401

    def test_list_empty_for_new_user(self, client):
        h = _new_user(client)
        res = client.get(URL, headers=h)
        assert res.status_code == 200
        assert res.json() == []

    def test_list_returns_processing_document(self, upload_user):
        """Documents in 'processing' state appear in the listing."""
        c, h = upload_user["client"], upload_user["headers"]
        with mock_services():
            c.post(URL, files=_pdf("listed.pdf"), headers=h)
        res = c.get(URL, headers=h)
        assert res.status_code == 200
        filenames = [d["original_filename"] for d in res.json()]
        assert "listed.pdf" in filenames

    def test_list_returns_ready_document(self, upload_user):
        """Documents in 'ready' state appear in the listing."""
        c, h = upload_user["client"], upload_user["headers"]
        with mock_services():
            r = c.post(URL, files=_pdf("ready_listed.pdf"), headers=h)
        mark_doc_ready(r.json()["document"]["id"])
        res = c.get(URL, headers=h)
        assert res.status_code == 200
        filenames = [d["original_filename"] for d in res.json()]
        assert "ready_listed.pdf" in filenames

    def test_list_does_not_expose_other_users_documents(self, client, upload_user):
        """A separate user must only see their own documents."""
        c, h = upload_user["client"], upload_user["headers"]
        with mock_services():
            c.post(URL, files=_pdf("private.pdf"), headers=h)

        h2 = _new_user(client)
        res = client.get(URL, headers=h2)
        assert res.status_code == 200
        filenames = [d["original_filename"] for d in res.json()]
        assert "private.pdf" not in filenames

    def test_list_includes_failed_documents_with_failed_status(self, upload_user):
        """Documents that failed to store are returned with status=failed so the
        frontend can display a meaningful error to the user."""
        c, h = upload_user["client"], upload_user["headers"]
        with (
            patch("app.api.v1.uploads.validate_and_scan", return_value="application/pdf"),
            patch("app.api.v1.uploads.compute_sha256", return_value=uuid.uuid4().hex),
            patch("app.api.v1.uploads.upload_file", side_effect=StorageError("fail")),
        ):
            c.post(URL, files=_pdf("failed.pdf"), headers=h)

        res = c.get(URL, headers=h)
        assert res.status_code == 200
        docs = {d["original_filename"]: d for d in res.json()}
        assert "failed.pdf" in docs
        assert docs["failed.pdf"]["status"] == "failed"

    def test_list_response_shape(self, upload_user):
        c, h = upload_user["client"], upload_user["headers"]
        with mock_services():
            c.post(URL, files=_pdf("shape.pdf"), headers=h)
        res = c.get(URL, headers=h)
        assert res.status_code == 200
        assert len(res.json()) > 0
        for doc in res.json():
            assert "id" in doc
            assert "original_filename" in doc
            assert "mime_type" in doc
            assert "size_bytes" in doc
            assert "status" in doc
            assert "created_at" in doc
            assert "storage_key" not in doc

    def test_list_returns_all_user_documents(self, client):
        """All documents belonging to a user appear in the listing."""
        h = _new_user(client)
        uploaded_ids = set()
        for name in ("first.pdf", "second.pdf", "third.pdf"):
            with mock_services():
                r = client.post(URL, files=_pdf(name), headers=h)
            assert r.status_code == 201
            uploaded_ids.add(r.json()["document"]["id"])

        res = client.get(URL, headers=h)
        assert res.status_code == 200
        returned_ids = {d["id"] for d in res.json()}
        assert uploaded_ids.issubset(returned_ids)


# ---------------------------------------------------------------------------
# GET /uploads/{id}
# ---------------------------------------------------------------------------

class TestGetDocument:
    @pytest.fixture(scope="class")
    def uploaded_doc(self, upload_user):
        """
        Uploads a document and marks it ready, simulating worker completion.
        GET /{id} only returns 'ready' documents.
        """
        c, h = upload_user["client"], upload_user["headers"]
        with mock_services(mime="application/pdf"):
            res = c.post(URL, files=_pdf("detail.pdf"), headers=h)
        assert res.status_code == 201
        doc = res.json()["document"]
        mark_doc_ready(doc["id"])
        return doc

    def test_get_returns_document_with_presigned_url(self, upload_user, uploaded_doc):
        c, h = upload_user["client"], upload_user["headers"]
        with patch("app.api.v1.uploads.generate_presigned_url", return_value=PRESIGNED_URL):
            res = c.get(f"{URL}/{uploaded_doc['id']}", headers=h)
        assert res.status_code == 200
        body = res.json()
        assert body["id"] == uploaded_doc["id"]
        assert body["original_filename"] == uploaded_doc["original_filename"]
        assert body["download_url"] == PRESIGNED_URL

    def test_get_requires_auth(self, client, uploaded_doc):
        res = client.get(f"{URL}/{uploaded_doc['id']}")
        assert res.status_code == 401

    def test_get_not_found_returns_404(self, upload_user):
        c, h = upload_user["client"], upload_user["headers"]
        res = c.get(f"{URL}/999999", headers=h)
        assert res.status_code == 404

    def test_get_processing_document_returns_404(self, upload_user):
        """GET /{id} only exposes ready documents; processing ones return 404."""
        c, h = upload_user["client"], upload_user["headers"]
        with mock_services():
            r = c.post(URL, files=_pdf("proc.pdf"), headers=h)
        assert r.status_code == 201
        doc_id = r.json()["document"]["id"]
        # Do NOT mark as ready — it stays in processing
        with patch("app.api.v1.uploads.generate_presigned_url", return_value=PRESIGNED_URL):
            res = c.get(f"{URL}/{doc_id}", headers=h)
        assert res.status_code == 404

    def test_get_wrong_user_returns_404(self, client, uploaded_doc):
        """Another user must not retrieve a document by its ID."""
        h2 = _new_user(client)
        with patch("app.api.v1.uploads.generate_presigned_url", return_value=PRESIGNED_URL):
            res = client.get(f"{URL}/{uploaded_doc['id']}", headers=h2)
        assert res.status_code == 404

    def test_get_storage_error_returns_502(self, upload_user, uploaded_doc):
        c, h = upload_user["client"], upload_user["headers"]
        with patch(
            "app.api.v1.uploads.generate_presigned_url",
            side_effect=StorageError("R2 down"),
        ):
            res = c.get(f"{URL}/{uploaded_doc['id']}", headers=h)
        assert res.status_code == 502

    def test_get_response_does_not_expose_storage_key(self, upload_user, uploaded_doc):
        c, h = upload_user["client"], upload_user["headers"]
        with patch("app.api.v1.uploads.generate_presigned_url", return_value=PRESIGNED_URL):
            res = c.get(f"{URL}/{uploaded_doc['id']}", headers=h)
        assert "storage_key" not in res.json()


# ---------------------------------------------------------------------------
# DELETE /uploads/{id}
# ---------------------------------------------------------------------------

class TestDeleteDocument:
    def _upload(self, upload_user, name="to_delete.pdf") -> int:
        c, h = upload_user["client"], upload_user["headers"]
        with mock_services():
            res = c.post(URL, files=_pdf(name), headers=h)
        assert res.status_code == 201
        return res.json()["document"]["id"]

    def test_delete_success_returns_204(self, upload_user):
        c, h = upload_user["client"], upload_user["headers"]
        doc_id = self._upload(upload_user)
        with patch("app.api.v1.uploads.delete_file"):
            res = c.delete(f"{URL}/{doc_id}", headers=h)
        assert res.status_code == 204

    def test_delete_removes_document_from_listing(self, upload_user):
        c, h = upload_user["client"], upload_user["headers"]
        doc_id = self._upload(upload_user, "gone_from_list.pdf")
        with patch("app.api.v1.uploads.delete_file"):
            c.delete(f"{URL}/{doc_id}", headers=h)
        ids = [d["id"] for d in c.get(URL, headers=h).json()]
        assert doc_id not in ids

    def test_delete_removes_record_from_db(self, upload_user):
        """After delete, GET by ID must return 404 even after marking ready."""
        c, h = upload_user["client"], upload_user["headers"]
        doc_id = self._upload(upload_user, "db_gone.pdf")
        mark_doc_ready(doc_id)

        with patch("app.api.v1.uploads.delete_file"):
            c.delete(f"{URL}/{doc_id}", headers=h)

        with patch("app.api.v1.uploads.generate_presigned_url", return_value=PRESIGNED_URL):
            res = c.get(f"{URL}/{doc_id}", headers=h)
        assert res.status_code == 404

    def test_delete_requires_auth(self, client, upload_user):
        doc_id = self._upload(upload_user, "auth_guard.pdf")
        res = client.delete(f"{URL}/{doc_id}")
        assert res.status_code == 401

    def test_delete_not_found_returns_404(self, upload_user):
        c, h = upload_user["client"], upload_user["headers"]
        with patch("app.api.v1.uploads.delete_file"):
            res = c.delete(f"{URL}/999999", headers=h)
        assert res.status_code == 404

    def test_delete_wrong_user_returns_404(self, client, upload_user):
        """A different user must not delete another user's document."""
        doc_id = self._upload(upload_user, "other_doc.pdf")
        h2 = _new_user(client)
        with patch("app.api.v1.uploads.delete_file"):
            res = client.delete(f"{URL}/{doc_id}", headers=h2)
        assert res.status_code == 404

    def test_delete_succeeds_even_when_r2_fails(self, upload_user):
        """R2 StorageError must not block deletion — the DB record is removed
        and 204 is returned so users are never stuck with undeletable documents."""
        c, h = upload_user["client"], upload_user["headers"]
        doc_id = self._upload(upload_user, "storage_fail.pdf")
        with patch("app.api.v1.uploads.delete_file", side_effect=StorageError("R2 down")):
            res = c.delete(f"{URL}/{doc_id}", headers=h)
        assert res.status_code == 204
        # DB record must be gone regardless
        ids = [d["id"] for d in c.get(URL, headers=h).json()]
        assert doc_id not in ids
