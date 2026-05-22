# API Reference

Base URL: `/api/v1`  
Interactive docs: `/api/docs` (Swagger UI) · `/api/redoc` (ReDoc)

All protected endpoints require:

```
Authorization: Bearer <access_token>
```

---

## Authentication

### `POST /auth/register`

Create a new account.

**Rate limit:** 3 requests / hour per IP.

=== "Request"
    ```json
    {
      "email": "jane@example.com",
      "username": "jane_smith",
      "password": "SecurePass1"
    }
    ```

=== "Response `201`"
    ```json
    {
      "id": 1,
      "email": "jane@example.com",
      "username": "jane_smith",
      "is_active": true,
      "is_premium": false,
      "is_admin": false,
      "email_verified": false,
      "created_at": "2025-04-21T10:00:00Z"
    }
    ```

    A verification email is sent automatically. The account cannot log in until the email is confirmed.

=== "Errors"
    | Status | Detail |
    |---|---|
    | `400` | Email already registered |
    | `400` | Username already taken |
    | `422` | Validation error (password too weak, username invalid chars) |

---

### `GET /auth/verify-email`

Consume a verification token sent to the user's email address.

**Query params:** `?token=<raw_token>`

=== "Response `200`"
    ```json
    { "message": "Email verified successfully" }
    ```

=== "Errors"
    | Status | Detail |
    |---|---|
    | `400` | Invalid or expired token |

---

### `POST /auth/resend-verification`

Re-send the verification email. Safe to call multiple times — previous tokens are invalidated.

**Rate limit:** 3 requests / hour per IP (shared with `/forgot-password`).

=== "Request"
    ```json
    { "email": "jane@example.com" }
    ```

=== "Response `200`"
    ```json
    { "message": "If that email is registered and unverified, a new link has been sent." }
    ```

---

### `POST /auth/login`

Authenticate and receive an access token. Accepts email **or** username.

**Rate limit:** 5 requests / 15 minutes per IP.

=== "Request"

    Form-encoded (`application/x-www-form-urlencoded`):

    ```
    username=jane_smith&password=SecurePass1
    ```

    `username` accepts either the username or email address.

=== "Response `200`"
    ```json
    {
      "access_token": "eyJhbGci...",
      "token_type": "bearer"
    }
    ```

=== "Errors"
    | Status | Detail |
    |---|---|
    | `401` | Invalid credentials |
    | `403` | Inactive account |
    | `403` | `email_not_verified` — account exists but email not confirmed |
    | `429` | Rate limit exceeded |

---

### `GET /auth/me`

Return the authenticated user's profile.

=== "Response `200`"
    ```json
    {
      "id": 1,
      "email": "jane@example.com",
      "username": "jane_smith",
      "is_active": true,
      "is_premium": false,
      "is_admin": false,
      "email_verified": true,
      "created_at": "2025-04-21T10:00:00Z"
    }
    ```

---

### `POST /auth/change-password`

Change the authenticated user's password.

=== "Request"
    ```json
    {
      "old_password": "SecurePass1",
      "new_password": "NewSecure2",
      "confirm_password": "NewSecure2"
    }
    ```

=== "Response `200`"
    ```json
    { "message": "Password changed successfully" }
    ```

=== "Errors"
    | Status | Detail |
    |---|---|
    | `400` | Old password incorrect |
    | `422` | Passwords do not match / too weak |

---

### `POST /auth/forgot-password`

Send a password reset email. Always returns `200` regardless of whether the email exists (prevents enumeration).

=== "Request"
    ```json
    { "email": "jane@example.com" }
    ```

=== "Response `200`"
    ```json
    { "message": "If that email is registered, a reset link has been sent." }
    ```

---

### `POST /auth/reset-password`

Consume a reset token and set a new password.

=== "Request"
    ```json
    {
      "token": "<reset_token>",
      "new_password": "NewSecure2",
      "confirm_password": "NewSecure2"
    }
    ```

=== "Response `200`"
    ```json
    { "message": "Password reset successfully" }
    ```

=== "Errors"
    | Status | Detail |
    |---|---|
    | `400` | Invalid or expired token |

---

## Documents

### `POST /uploads`

Upload a document. The file is scanned by ClamAV, stored in R2, and a background job is enqueued to process it.

**Rate limit:** 3 req / hour (free) · 10 req / hour (premium).  
**Quota:** 5 documents (free) · 50 documents (premium). Quota is counted on `ready` documents only.

=== "Request"

    `multipart/form-data`, field name `file`.

    Accepted types: `application/pdf`, `text/plain`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document`.  
    Max size: 25 MB.

=== "Response `201`"
    ```json
    {
      "message": "File uploaded successfully",
      "document": {
        "id": 42,
        "original_filename": "my_thesis.pdf",
        "mime_type": "application/pdf",
        "size_bytes": 4194304,
        "status": "processing",
        "failure_reason": null,
        "created_at": "2025-04-21T10:05:00Z"
      }
    }
    ```

=== "Errors"
    | Status | Detail |
    |---|---|
    | `400` | File already uploaded (SHA-256 duplicate) |
    | `400` | Virus detected |
    | `400` | Unsupported file type |
    | `413` | File too large |
    | `429` | Upload rate limit exceeded |
    | `503` | ClamAV unavailable |

---

### `GET /uploads`

List all documents for the authenticated user, ordered newest first. Includes `ready`, `processing`, and `failed` documents.

=== "Response `200`"
    ```json
    [
      {
        "id": 42,
        "original_filename": "my_thesis.pdf",
        "mime_type": "application/pdf",
        "size_bytes": 4194304,
        "status": "ready",
        "failure_reason": null,
        "created_at": "2025-04-21T10:05:00Z"
      }
    ]
    ```

---

### `GET /uploads/{document_id}`

Return document metadata including a **presigned download URL** valid for 1 hour.

=== "Response `200`"
    ```json
    {
      "id": 42,
      "original_filename": "my_thesis.pdf",
      "mime_type": "application/pdf",
      "size_bytes": 4194304,
      "status": "ready",
      "failure_reason": null,
      "created_at": "2025-04-21T10:05:00Z",
      "download_url": "https://r2.cloudflarestorage.com/..."
    }
    ```

=== "Errors"
    | Status | Detail |
    |---|---|
    | `404` | Document not found or not owned by user |

---

### `DELETE /uploads/{document_id}`

Delete the document, its R2 object, and all associated rows (sections, chunks, summary).

=== "Response `200`"
    ```json
    { "message": "Document deleted successfully" }
    ```

---

### `GET /uploads/{document_id}/sections`

Return all chapter sections for a `ready` document, ordered by `section_index`.

=== "Response `200`"
    ```json
    [
      {
        "id": 1,
        "document_id": 42,
        "section_index": 0,
        "title": "Abstract",
        "summary": "This chapter presents...",
        "model": "claude-haiku-4-5",
        "created_at": "2025-04-21T10:06:00Z"
      },
      {
        "id": 2,
        "document_id": 42,
        "section_index": 1,
        "title": "Chapter 1: Introduction",
        "summary": "The study investigates...",
        "model": "claude-haiku-4-5",
        "created_at": "2025-04-21T10:06:00Z"
      }
    ]
    ```

=== "Errors"
    | Status | Detail |
    |---|---|
    | `404` | Document not found, not owned by user, or not in `ready` state |

---

### `GET /uploads/{document_id}/summary`

Return the legacy whole-document summary (if available).

!!! note
    New documents are summarised at the section level via `/sections`. This endpoint may return `404` for documents processed after the per-section pipeline was introduced.

=== "Response `200`"
    ```json
    {
      "document_id": 42,
      "summary": "This thesis investigates...",
      "model": "claude-haiku-4-5",
      "created_at": "2025-04-21T10:06:00Z"
    }
    ```

---

## Admin

All admin endpoints require `is_admin = true`. Non-admin requests receive `403 Forbidden`.

### `GET /admin/metrics`

Return a live snapshot of server metrics (request counts, error rates, latency percentiles).

=== "Response `200`"
    ```json
    {
      "request_count": 1240,
      "error_count": 3,
      "p50_latency_ms": 42,
      "p95_latency_ms": 310,
      "p99_latency_ms": 820
    }
    ```
