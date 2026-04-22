# Design Decisions

Key architectural choices and the reasoning behind them.

---

## ARQ over Celery for background jobs

**Decision:** Use ARQ (async Redis queue) instead of Celery.

**Why:** The processing pipeline is `async`-heavy (Anthropic API calls, S3 downloads). ARQ is natively async and integrates cleanly with FastAPI's `asyncio` event loop. Celery requires a separate threading model or the `gevent` adapter to handle async tasks, which adds operational complexity.

**Tradeoff:** ARQ has a smaller ecosystem and fewer monitoring tools than Celery. Acceptable at this scale.

---

## pgvector over a dedicated vector database

**Decision:** Store embeddings in PostgreSQL via the `pgvector` extension rather than using a dedicated vector store (Pinecone, Weaviate, Qdrant).

**Why:** The document corpus per user is small (max 50 documents, each chunked into ~30–100 chunks). A dedicated vector database adds an external dependency and operational overhead that is not justified at this scale. PostgreSQL with an HNSW index provides sub-millisecond ANN search for this data size.

**Tradeoff:** If the user base grows significantly and global similarity search (across all users' documents) is needed, migrating to a dedicated vector store would be worthwhile.

---

## Per-section summarisation over whole-document summarisation

**Decision:** Summarise each chapter independently rather than producing a single document-level summary.

**Why:** Thesis papers are long (often 60–120 pages). Sending the full text to Claude Haiku would exceed context window limits and produce lower-quality summaries. Chapter-level summaries are also more useful — researchers want to understand specific contributions, not a 3-sentence abstract of the whole paper.

**Tradeoff:** Processing time scales linearly with chapter count. A 10-chapter document makes 10 Anthropic API calls. Per-section failures are non-fatal — the section is stored with `summary=NULL` and the document still reaches `ready` status.

---

## Cloudflare R2 over AWS S3

**Decision:** Use Cloudflare R2 for object storage.

**Why:** R2 has zero egress fees, which matters when users open documents frequently (each open generates a presigned URL and a download). The S3-compatible API means the integration (`boto3`) is identical to AWS S3.

**Tradeoff:** R2 has fewer advanced features (no S3 lifecycle rules, no replication across regions). Not relevant for this use case.

---

## SHA-256 deduplication per user

**Decision:** Compute `SHA-256(file_bytes)` on upload and reject duplicates per user (`content_hash` is unique per `user_id`).

**Why:** Prevents users from wasting quota and processing time by re-uploading the same paper. The hash is computed before the ClamAV scan to short-circuit early.

**Tradeoff:** Two users uploading the same paper each get their own stored copy. Cross-user deduplication was deliberately excluded to keep storage keys isolated by user.

---

## Stateless JWT with no refresh tokens

**Decision:** Issue a single 30-minute access token on login. No refresh token flow.

**Why:** Simplicity. The current use case is single-session (one browser tab). A refresh token flow requires secure HttpOnly cookie handling or a token rotation endpoint, which adds surface area for auth bugs.

**Tradeoff:** Users are logged out every 30 minutes. Acceptable for a research tool; would need revisiting for a mobile or long-session use case.

---

## is_admin boolean over a roles system

**Decision:** Use a single `is_admin` boolean on the `User` model rather than a roles/permissions table.

**Why:** There is currently one privileged operation (viewing server metrics). A full RBAC system (roles, permissions, role-permission mappings) would be over-engineering for this.

**Tradeoff:** Adding a third role (e.g. `moderator`) would require a schema change. If more than 2–3 privilege levels are ever needed, migrating to a roles table is straightforward.

---

## Client-side citation generation

**Decision:** All citation formatting (APA, MLA, Chicago, Harvard, IEEE, Vancouver) is implemented in the browser. No backend endpoint.

**Why:** Citation formatting is deterministic string manipulation that requires no server-side state. Moving it to the backend would add an API endpoint, a request round-trip, and test surface for no benefit.

**Tradeoff:** Citation formatting logic is duplicated if a mobile app or third-party integration ever needs it. At that point, a shared utility package would be the right abstraction.
