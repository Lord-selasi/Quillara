# System Overview

## Component diagram

```mermaid
graph TD
    Browser["Browser\n(React + TanStack Query)"]

    subgraph API ["FastAPI Server"]
        Auth["Auth router\n/api/v1/auth"]
        Uploads["Uploads router\n/api/v1/uploads"]
        Admin["Admin router\n/api/v1/admin"]
        Middleware["Rate limiter · CORS · Logging"]
    end

    subgraph Workers ["ARQ Worker"]
        Task["process_document task"]
        Splitter["Splitter"]
        Cleaner["Cleaner"]
        Embedder["Embedder (MiniLM)"]
        Summariser["Summariser (Claude Haiku)"]
    end

    subgraph Storage ["External services"]
        PG[("PostgreSQL\n+ pgvector")]
        R2["Cloudflare R2\n(object storage)"]
        Redis[("Redis\n(job queue)")]
        ClamAV["ClamAV\n(antivirus)"]
        Anthropic["Anthropic API\n(Claude Haiku)"]
    end

    Browser -->|HTTPS JSON| Middleware
    Middleware --> Auth
    Middleware --> Uploads
    Middleware --> Admin
    Auth --> PG
    Uploads --> PG
    Uploads --> R2
    Uploads --> ClamAV
    Uploads -->|enqueue job| Redis
    Admin --> PG
    Redis -->|dequeue| Task
    Task --> Splitter --> Cleaner --> Embedder --> PG
    Task --> Summariser -->|Anthropic API| Anthropic
    Summariser --> PG
    Task --> R2
```

---

## Request lifecycle — document upload

```mermaid
sequenceDiagram
    participant Browser
    participant API
    participant ClamAV
    participant R2
    participant Redis
    participant Worker
    participant Anthropic

    Browser->>API: POST /api/v1/uploads (multipart)
    API->>API: Validate JWT, quota, mime type, file size
    API->>ClamAV: Scan bytes
    ClamAV-->>API: Clean
    API->>R2: Upload bytes (storage_key = uploads/{user_id}/{uuid}.ext)
    API->>API: Insert Document row (status=processing)
    API->>Redis: Enqueue process_document(document_id)
    API-->>Browser: 201 { message, document }

    Worker->>R2: Download raw bytes
    Worker->>Worker: split_sections()
    Worker->>Worker: clean_text() per section
    Worker->>Worker: semantic_chunk() full text + embed()
    Worker->>Anthropic: summarize() per section (Claude Haiku)
    Anthropic-->>Worker: Summary text
    Worker->>API DB: Insert DocumentSection rows
    Worker->>API DB: Insert DocumentChunk rows (with embeddings)
    Worker->>API DB: Document.status = ready
    Browser->>API: GET /api/v1/uploads (polling every 4s)
    API-->>Browser: Document.status = ready
```

---

## Authentication flow

JWT-based, stateless. No refresh tokens — access tokens expire after 30 minutes (configurable via `ACCESS_TOKEN_EXPIRE_MINUTES`).

```mermaid
sequenceDiagram
    participant Browser
    participant API
    participant DB
    participant Email as Resend (email)

    Browser->>API: POST /api/v1/auth/register
    API->>DB: Create user (email_verified=false)
    API->>Email: send_verification_email (ARQ job)
    API-->>Browser: 201 { user }

    Note over Browser,Email: User clicks link in email
    Browser->>API: GET /api/v1/auth/verify-email?token=...
    API->>DB: Validate token hash, set email_verified=true
    API-->>Browser: 200 { message }

    Browser->>API: POST /api/v1/auth/login (username/password)
    API->>DB: Lookup user by email or username
    API->>API: Verify Argon2 hash
    API->>DB: Check email_verified — reject 403 if false
    API-->>Browser: { access_token, token_type }

    Browser->>API: GET /api/v1/uploads (Authorization: Bearer <token>)
    API->>API: Decode JWT, extract user_id
    API->>DB: Load User by user_id
    API-->>Browser: [ documents ]
```

Password reset uses a short-lived token (default: 30 minutes) stored on the `User` row (`reset_token`, `reset_token_expires_at`). The token is sent via Resend and consumed on `POST /api/v1/auth/reset-password`. Both reset and verification tokens are stored as SHA-256 hashes; the raw token travels only in the email link.

---

## Rate limiting

Implemented with [SlowAPI](https://github.com/laurents/slowapi) (a Starlette-compatible wrapper around `limits`). Limits are enforced per IP address using a Redis sliding-window log.

| Endpoint | Limit |
|---|---|
| All routes | 60 req / minute (global) |
| `POST /auth/login` | 5 req / 15 minutes |
| `POST /auth/register` | 3 req / hour |
| `POST /uploads` (free tier) | 3 req / hour |
| `POST /uploads` (premium) | 10 req / hour |

---

## Antivirus scanning

Every uploaded file is scanned via ClamAV before it is written to R2 or persisted to the database. If the daemon is unreachable, the upload is rejected with `503`. If a threat is detected the upload is rejected with `400`.

---

## Deployment considerations

- **API** — stateless; can be horizontally scaled behind a load balancer.
- **Worker** — stateless; multiple ARQ worker processes can run in parallel pulling from the same Redis queue.
- **Database** — single PostgreSQL instance with pgvector. The HNSW index on `document_chunks.embedding` requires the `pgvector` extension (`CREATE EXTENSION vector`).
- **File storage** — Cloudflare R2 is used instead of AWS S3 to avoid egress fees. Presigned GET URLs expire after 1 hour (`R2_PRESIGNED_URL_EXPIRES`).
