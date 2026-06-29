# Design Decisions

Key architectural choices and the reasoning behind them.

---

## "Archival Intelligence" visual identity over generic AI-SaaS styling

**Decision:** Adopt a deep pine green + antique gold + warm parchment/ink palette
with a literary serif (Fraunces) for display type, codified as semantic CSS-variable
tokens. Full spec: [Design System](../design/design-system.md).

**Why:** The original palette (violet `brand` scale, cool `slate` neutrals, a
`violet→cyan` gradient) is the textbook AI-SaaS look and made Quillara
indistinguishable from Perplexity/ChatPDF. A scholarly, warm, archival identity
signals "serious research intelligence" and is memorable in the research-tools space.

**Tradeoff:** ~1,100 hardcoded `slate-*`/`violet-*`/`cyan-*` classes existed. Rather
than migrate every component at once, the legacy scales are remapped to Stone/Pine/Gold
in `tailwind.config.js` (instant reskin), with semantic tokens introduced for all new
work. The two systems coexist until components are migrated incrementally.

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

---

## Cookie-based auth over Bearer token in Authorization header

**Decision:** Store the JWT in an `HttpOnly` cookie rather than returning it in the response body for the client to store in `localStorage` or memory.

**Why:** `HttpOnly` cookies are inaccessible to JavaScript, eliminating the XSS exfiltration vector that affects `localStorage`-stored tokens. The `SameSite=Strict` attribute and CSRF double-submit pattern together prevent CSRF abuse of the automatic cookie attachment.

**Tradeoff:** Requires CSRF protection on mutating endpoints. Bearer-token clients (mobile apps, CLI tools) cannot use the cookie flow and would need a separate token endpoint.

---

## CSRF: double-submit cookie pattern with pre-auth exemptions

**Decision:** Implement CSRF protection as a double-submit cookie: the server sets a `csrf_token` cookie (readable by JS), and mutating requests must echo it in the `X-CSRF-Token` header. Pre-auth endpoints (`/auth/login`, `/auth/register`, `/auth/forgot-password`, `/auth/reset-password`) are unconditionally exempt.

**Why:** The double-submit pattern is stateless — no server-side token store is needed. Pre-auth endpoints are unauthenticated by definition: no `access_token` cookie exists at that point, so CSRF has no power (there is no privileged session to forge a request against). Exempting them prevents false 403s during login/register flows while preserving the protection where it actually matters.

**Tradeoff:** Requests that carry a `Bearer` token in the `Authorization` header are also exempt (API clients). The CSRF check is only meaningful when the browser's automatic cookie attachment is the attack vector.

---

## SSRF mitigation: validate-then-original-URL over DNS pinning

**Decision:** For URL imports, resolve the hostname to an IP, validate that IP is not in a private/loopback/link-local range (SSRF check), then discard the IP and fetch using the original hostname URL.

**Why:** The alternative — substituting the resolved IP into the URL — causes TLS certificate verification failures for every HTTPS URL because the SNI hostname no longer matches the IP in the URL. In practice, DNS rebinding attacks complete in seconds and the server fetch completes in milliseconds, so the rebinding window between validation and fetch is negligible in a server-side context.

**Tradeoff:** Theoretically a fast DNS rebind could swap the IP between validation and fetch. Mitigated by: (1) the sub-second fetch window, (2) redirect following is disabled (one DNS lookup only), and (3) the threat model for an academic paper importer is low.

---

## ClamAV fail-closed with `CLAMAV_ENABLED` toggle

**Decision:** If ClamAV is unreachable, uploads are rejected (fail-closed) rather than allowed through. A `CLAMAV_ENABLED=False` flag bypasses scanning entirely for local development.

**Why:** Failing open would allow malware uploads during any ClamAV downtime or restart window. The toggle exists because running ClamAV locally is heavyweight and unnecessary in development where real uploads are not happening.

**Tradeoff:** `CLAMAV_ENABLED=False` must never be set in production. This is enforced by documentation and the `.env.example` default of `True`.

---

## Vite proxy for CORS elimination in development

**Decision:** In local development, `VITE_API_BASE_URL` is left empty so all API requests route through the Vite dev server proxy (`/api → http://localhost:8000`). The browser sees all requests as same-origin.

**Why:** Configuring CORS for every developer machine variation (IPv4 vs IPv6 loopback, varying ports) is fragile and error-prone. The proxy makes CORS entirely irrelevant in dev without changing backend CORS configuration. Production still uses a separate domain with explicit `ALLOWED_ORIGINS`.

**Tradeoff:** The proxy introduces a slight dev-only difference in the network path. Bugs that only manifest under cross-origin conditions (e.g. cookie `SameSite` mismatches) require testing against a staging environment.

---

## Cursor-based pagination for chat messages

**Decision:** Chat history is paginated using `before_id` (a message ID cursor) rather than `offset`/`page`.

**Why:** Offset pagination is unstable when new messages arrive — a new message inserted before the offset shifts every subsequent page. Cursor pagination anchors to a specific message ID and is stable regardless of concurrent writes.

**Tradeoff:** Random-access page jumps ("go to page 5") are not possible with cursor pagination. Not needed for a linear chat history UI.

---

## Redis cache for related paper discovery (Semantic Scholar)

**Decision:** Cache Semantic Scholar API responses in Redis with a TTL, keyed by paper title.

**Why:** Related paper results for a given paper title are stable over hours/days. Hitting the Semantic Scholar API on every request adds latency (~300–800 ms) and risks rate limiting. Redis TTL-based caching eliminates both concerns for repeated lookups.

**Tradeoff:** Cached results may be stale if a paper receives new citations during the TTL window. Acceptable for a discovery feature where freshness is not critical.

---

## Email verification token: SHA-256 hash storage

**Decision:** Store only the SHA-256 hash of the verification token in the database; send the raw token in the email link.

**Why:** Same pattern as password reset tokens. If the database is compromised, raw tokens stored in plain text could be used to verify arbitrary accounts. Storing the hash means an attacker cannot derive the raw token needed to hit the verification endpoint.

**Tradeoff:** The raw token is single-use and consumed on first valid request. Re-sending generates a new token and invalidates the previous hash.

---

## Light / dark mode: class strategy with ThemeContext

**Decision:** Use Tailwind's `darkMode: 'class'` strategy, driven by a `ThemeProvider` React context that persists preference to `localStorage('quillara-theme')` and defaults to dark.

**Why:** Class-based dark mode gives full control over per-component theming without relying on the OS media query, which some users have set differently from their preferred app theme. Defaulting to dark preserves the existing look for current users who hadn't chosen a preference.

**Tradeoff:** Theme must be explicitly applied to every new page/component via `dark:` Tailwind variants. Missing a `dark:` variant degrades gracefully (light fallback) rather than breaking.

---

## localStorage for chat draft persistence

**Decision:** In-progress chat messages are persisted to `localStorage` keyed by session ID, so drafts survive page refresh.

**Why:** Losing a half-written message on accidental navigation is a significant UX friction point. `localStorage` persistence is zero-cost server-side and requires no API changes.

**Tradeoff:** Drafts are not synced across devices or browsers. Acceptable for a single-session research tool.

---

## Route-based code splitting with lazy-loaded chunks

**Decision:** Every page route is loaded via `React.lazy` + `Suspense` rather than imported eagerly into a single bundle. Each route compiles to its own hashed chunk, fetched on first navigation.

**Why:** Eager imports produced one ~1.34 MB bundle (416 KB gzip) that every entry page — including the lightweight `/login` form — had to download before first render, dragging React Flow (the citation graph) and the full chat UI onto the critical path. Splitting per route drops the entry bundle to ~254 KB gzip (−39%); heavy routes like `/citation-graph` and `/chat` only load when visited.

**Tradeoff:** Lazy chunks can 404 after a deploy. The frontend ships to S3 with `aws s3 sync --delete`, which removes the previous build's hashed chunks; a tab opened before the deploy still references them. `ErrorBoundary` detects the dynamic-import failure and forces a one-time reload (guarded against loops via a 10 s `sessionStorage` timestamp) to fetch the fresh `index.html` and chunks. First navigation to an uncached route also shows a brief `Suspense` fallback instead of an instant transition.
