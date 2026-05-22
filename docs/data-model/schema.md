# Data Model

## Entity-relationship diagram

```mermaid
erDiagram
    users {
        int id PK
        string email UK
        string username UK
        string hashed_password
        bool is_active
        bool is_premium
        bool is_admin
        bool email_verified
        string email_verification_token
        datetime email_verification_token_expires_at
        string reset_token
        datetime reset_token_expires_at
        datetime created_at
        datetime updated_at
    }

    documents {
        int id PK
        int user_id FK
        string original_filename
        string mime_type
        bigint size_bytes
        string content_hash
        string storage_key UK
        enum status
        string failure_reason
        datetime created_at
        datetime updated_at
    }

    document_sections {
        int id PK
        int document_id FK
        int section_index
        string title
        text content
        text summary
        string model
        datetime created_at
    }

    document_chunks {
        int id PK
        int document_id FK
        int chunk_index
        text content
        int token_count
        vector embedding
    }

    document_summaries {
        int id PK
        int document_id FK "UNIQUE"
        text summary
        string model
        datetime created_at
    }

    users ||--o{ documents : "owns"
    documents ||--o{ document_sections : "split into"
    documents ||--o{ document_chunks : "chunked into"
    documents ||--o| document_summaries : "has"
```

---

## Table descriptions

### `users`

Stores registered accounts.

| Column | Type | Notes |
|---|---|---|
| `id` | `int` | Primary key |
| `email` | `varchar(255)` | Unique, indexed |
| `username` | `varchar(100)` | Unique, indexed |
| `hashed_password` | `varchar(255)` | Argon2 hash |
| `is_active` | `bool` | `false` = account disabled |
| `is_premium` | `bool` | Unlocks 50-document quota |
| `is_admin` | `bool` | Grants access to `/admin/metrics` |
| `email_verified` | `bool` | `false` until the user clicks the verification link |
| `email_verification_token` | `varchar(255)` | SHA-256 hash of the raw token sent by email; `NULL` once verified |
| `email_verification_token_expires_at` | `datetime` | Token expiry — 24 hours from registration (UTC) |
| `reset_token` | `varchar(255)` | Short-lived password reset token (SHA-256 hash) |
| `reset_token_expires_at` | `datetime` | Token expiry (UTC) |

---

### `documents`

One row per uploaded file. The file bytes live in Cloudflare R2; this table holds metadata only.

| Column | Type | Notes |
|---|---|---|
| `id` | `int` | Primary key |
| `user_id` | `int` | FK → `users.id` (CASCADE DELETE) |
| `original_filename` | `varchar(255)` | Display name as uploaded |
| `mime_type` | `varchar(100)` | Confirmed via magic bytes |
| `size_bytes` | `bigint` | Raw file size |
| `content_hash` | `varchar(64)` | SHA-256 hex — enforces per-user dedup |
| `storage_key` | `varchar(512)` | R2 object key (`uploads/{user_id}/{uuid}.ext`) |
| `status` | `enum` | `pending` → `processing` → `ready` / `failed` |
| `failure_reason` | `varchar(255)` | Human-readable reason when `status=failed` |

**Document status lifecycle:**

```mermaid
stateDiagram-v2
    [*] --> pending: File accepted, queued
    pending --> processing: Worker picks up job
    processing --> ready: All sections processed
    processing --> failed: Unrecoverable error
```

---

### `document_sections`

One row per detected chapter/section. Written by the background worker after `split_sections()` runs.

| Column | Type | Notes |
|---|---|---|
| `id` | `int` | Primary key |
| `document_id` | `int` | FK → `documents.id` (CASCADE DELETE) |
| `section_index` | `int` | 0-based position within the document |
| `title` | `varchar(512)` | Heading text; empty string for untitled sections |
| `content` | `text` | Cleaned section text |
| `summary` | `text` | Claude Haiku output; `NULL` if summarisation failed |
| `model` | `varchar(100)` | Model identifier used (e.g. `claude-haiku-4-5`) |

!!! note
    Summarisation failure for a single section is non-fatal. The section is stored with `summary=NULL` and the document still transitions to `ready`.

---

### `document_chunks`

Semantic chunks used for dense retrieval (RAG). Each chunk covers a contiguous span of text from the full document.

| Column | Type | Notes |
|---|---|---|
| `id` | `int` | Primary key |
| `document_id` | `int` | FK → `documents.id` (CASCADE DELETE) |
| `chunk_index` | `int` | 0-based position |
| `content` | `text` | Chunk text |
| `token_count` | `int` | Approximate word count |
| `embedding` | `vector(384)` | `all-MiniLM-L6-v2` embedding |

An **HNSW approximate nearest-neighbour index** on `embedding` using `vector_cosine_ops` enables fast similarity search:

```sql
-- Created by SQLAlchemy in chunk.py
CREATE INDEX ix_document_chunks_embedding_cosine
ON document_chunks
USING hnsw (embedding vector_cosine_ops)
WITH (m = 16, ef_construction = 64);
```

---

### `document_summaries`

Single whole-document summary cache. One row per document (`UNIQUE` on `document_id`).

!!! note
    This table predates the per-section summarisation pipeline and is retained for backwards compatibility. New documents are summarised at the section level via `document_sections`. This table may be deprecated in a future migration.

| Column | Type | Notes |
|---|---|---|
| `id` | `int` | Primary key |
| `document_id` | `int` | FK → `documents.id` (UNIQUE, CASCADE DELETE) |
| `summary` | `text` | LLM output |
| `model` | `varchar(100)` | Model identifier |

---

## Indexes

| Table | Column | Type | Purpose |
|---|---|---|---|
| `users` | `email` | B-tree | Login lookup |
| `users` | `username` | B-tree | Login lookup |
| `users` | `email_verification_token` | B-tree | Token lookup on email verify |
| `users` | `reset_token` | B-tree | Token lookup on reset |
| `documents` | `user_id` | B-tree | Filter by owner |
| `documents` | `content_hash` | B-tree | Dedup check on upload |
| `documents` | `status` | B-tree | Filter by processing state |
| `document_sections` | `document_id` | B-tree | Fetch sections for a document |
| `document_chunks` | `document_id` | B-tree | Fetch chunks for a document |
| `document_chunks` | `embedding` | HNSW | ANN cosine similarity search |
