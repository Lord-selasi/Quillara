# Quillara

An AI-powered research platform for processing, understanding, and discussing academic papers. Upload PDFs, ask questions about them, identify research gaps, and get guidance from an AI research mentor — all in one place.

---

## Table of Contents

- [Features](#features)
- [Tech Stack](#tech-stack)
- [Architecture Overview](#architecture-overview)
- [Prerequisites](#prerequisites)
- [Quick Start with Docker](#quick-start-with-docker)
- [Manual Local Development](#manual-local-development)
  - [Backend Setup](#backend-setup)
  - [Frontend Setup](#frontend-setup)
- [Environment Variables](#environment-variables)
- [Database Migrations](#database-migrations)
- [Running Tests](#running-tests)
- [Project Structure](#project-structure)
- [API Reference](#api-reference)
- [Deployment](#deployment)
- [Security](#security)
- [License](#license)

---

## Features

### Document Management
- Upload **PDF, DOCX, and TXT** files up to 25 MB
- Import papers directly from **arXiv**, **DOI**, or any direct PDF URL
- Per-user **deduplication** via SHA-256 content hash
- Tiered quotas: **5 documents** (free) / **50 documents** (premium)
- Automatic **section detection** and structured content parsing

### AI Processing Pipeline
After every upload, a background worker automatically:
1. Splits the document into logical sections
2. Cleans and normalises text
3. Chunks content semantically and generates **vector embeddings** (stored in pgvector)
4. Summarises each section using **Claude Haiku**
5. Extracts metadata and citation information

### Retrieval-Augmented Chat
Three purpose-built chat modes, all backed by your own uploaded papers:

| Mode | What it does |
|---|---|
| **Chat** | RAG over selected papers — answers questions with cited source passages |
| **Gap Analysis** | Analyses paper summaries to surface research gaps, contradictions, and future directions |
| **Research Mentor** | Multi-turn advisor for refining questions, methodology, writing, and planning |

All responses stream in real time via **Server-Sent Events**.

### Additional Features
- **Citation generator** — APA, MLA, Chicago, Harvard, IEEE, Vancouver
- **Related paper discovery** via Semantic Scholar
- **Secure authentication** — HttpOnly cookies, CSRF protection, token versioning
- **Email verification** — new accounts must verify their email before logging in
- **Password reset** via email (Resend)
- **Rate limiting** on all sensitive endpoints
- **ClamAV antivirus scanning** on every uploaded file
- **Light / dark mode** — system-aware theme toggle persisted to localStorage

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | React 18, TypeScript, Vite, TailwindCSS, TanStack Query |
| **Backend** | FastAPI, Python 3.9+, SQLAlchemy, Alembic |
| **Database** | PostgreSQL 16 + pgvector (vector similarity search) |
| **Cache / Queue** | Redis 7 (rate limiting, background jobs via ARQ) |
| **File Storage** | Cloudflare R2 (S3-compatible) |
| **AI** | Anthropic Claude (Haiku for summaries, configurable for chat) |
| **Embeddings** | `all-MiniLM-L6-v2` via Sentence Transformers (384-dim) |
| **Antivirus** | ClamAV daemon (pyclamd) |
| **Email** | Resend API |
| **Observability** | Sentry (errors + performance), PostHog (product analytics) |
| **Container** | Docker + docker-compose |

---

## Architecture Overview

```
Browser
  │
  │  HTTP / SSE
  ▼
Frontend (React SPA)
  │
  │  REST API + SSE
  ▼
FastAPI Backend ──── PostgreSQL (docs, users, vectors, chat)
  │         │
  │         └──── Redis (rate limits, job queue)
  │
  └── Background Worker (ARQ)
        │
        ├── R2 (file download/upload)
        ├── Claude API (summarisation)
        └── Sentence Transformers (embeddings → pgvector)
```

All long-running work (embedding, summarisation) is handled by the **ARQ worker** so the API stays responsive. The API and worker share the same codebase and communicate only through Redis.

---

## Prerequisites

- **Docker & docker-compose** (for the quickest setup)
- Or, for manual setup:
  - Python 3.9+
  - Node.js 18+ and npm
  - PostgreSQL 14+ with the [pgvector extension](https://github.com/pgvector/pgvector)
  - Redis 7+
  - `libmagic` system library (`brew install libmagic` / `apt install libmagic1`)

---

## Quick Start with Docker

The fastest way to run the full stack locally.

**1. Clone the repository**

```bash
git clone https://github.com/Lord-Selasi/Quillara.git
cd Quillara
```

**2. Create the backend environment file**

```bash
cp Server/.env.example Server/.env
```

Open `Server/.env` and fill in the required values (see [Environment Variables](#environment-variables)). At minimum you need:

```
SECRET_KEY=<generate with: python3 -c "import secrets; print(secrets.token_urlsafe(48))">
ANTHROPIC_API_KEY=sk-ant-...
R2_ACCOUNT_ID=...
R2_ACCESS_KEY_ID=...
R2_SECRET_ACCESS_KEY=...
```

**3. Start all services**

```bash
docker-compose up --build
```

This starts:
- **API** on `http://localhost:8000`
- **Frontend** on `http://localhost:80`
- **PostgreSQL** on `localhost:5432`
- **Redis** on `localhost:6379`
- **ClamAV** on `localhost:3310`

Migrations run automatically on API startup. The first start takes longer while ClamAV downloads its virus database.

> **API docs** are available at `http://localhost:8000/api/docs` when `DEBUG=True`.

---

## Manual Local Development

Use this approach for active development with hot reload on both frontend and backend.

### Backend Setup

```bash
cd Server

# Create and activate a virtual environment
python3 -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Create your environment file
cp .env.example .env
# Edit .env — see Environment Variables section below

# Apply database migrations
alembic upgrade head

# Start the API server (hot reload enabled)
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Open a second terminal for the background worker:

```bash
cd Server
source .venv/bin/activate
python -m arq app.worker.WorkerSettings
```

> **ClamAV not installed locally?** Set `CLAMAV_ENABLED=False` in `Server/.env`. Uploads will skip antivirus scanning. Never use this setting in production.

### Frontend Setup

```bash
cd Frontend
npm install
npm run dev
```

The dev server starts at `http://localhost:5173`. API requests are proxied to `http://localhost:8000` via Vite — no CORS configuration needed in development.

---

## Environment Variables

### Backend — `Server/.env`

Copy `Server/.env.example` and fill in the values below.

#### Required

| Variable | Description |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string, e.g. `postgresql://user:pass@localhost:5432/quillara_dev` |
| `SECRET_KEY` | JWT signing secret — minimum 32 characters. Generate with `python3 -c "import secrets; print(secrets.token_urlsafe(48))"` |
| `ANTHROPIC_API_KEY` | Anthropic API key for Claude (chat + summarisation) |
| `R2_ACCOUNT_ID` | Cloudflare account ID |
| `R2_ACCESS_KEY_ID` | R2 access key |
| `R2_SECRET_ACCESS_KEY` | R2 secret key |
| `R2_BUCKET_NAME` | R2 bucket name (default: `quillara-uploads`) |

#### Authentication & Cookies

| Variable | Default | Description |
|---|---|---|
| `COOKIE_SECURE` | `True` | Set to `False` in local development (requires HTTPS otherwise) |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `30` | JWT expiry in minutes |

#### Email

| Variable | Default | Description |
|---|---|---|
| `RESEND_API_KEY` | — | Resend API key for sending transactional emails |
| `EMAIL_FROM` | `noreply@quillara.org` | Sender address — must be a verified domain in Resend |
| `EMAIL_FROM_NAME` | `Quillara` | Display name shown in email clients |
| `FRONTEND_URL` | `http://localhost:5173` | Used to build verification and password reset links |
| `EMAIL_VERIFICATION_EXPIRE_MINUTES` | `1440` | Verification link validity (24 hours) |

#### AI & Processing

| Variable | Default | Description |
|---|---|---|
| `CHAT_MODEL` | `claude-haiku-4-5` | Claude model for chat responses |
| `SUMMARY_MODEL` | `claude-haiku-4-5` | Claude model for section summarisation |
| `RAG_TOP_K` | `8` | Number of chunks retrieved per RAG query |
| `CHAT_HISTORY_LIMIT` | `20` | Max prior messages sent to the LLM |
| `EMBEDDING_MODEL` | `all-MiniLM-L6-v2` | Sentence Transformer model for embeddings |
| `EMBEDDING_DIM` | `384` | Embedding dimensionality (must match the model) |
| `SUMMARY_MAX_CHARS` | `8000` | Max section characters sent for summarisation |

#### Upload Limits & Rate Limiting

| Variable | Default | Description |
|---|---|---|
| `FREE_TIER_UPLOAD_LIMIT` | `5` | Max documents for free users |
| `PREMIUM_TIER_UPLOAD_LIMIT` | `50` | Max documents for premium users |
| `MAX_UPLOAD_SIZE_BYTES` | `26214400` | 25 MB |
| `FREE_TIER_UPLOAD_RATE_REQUESTS` | `3` | Uploads per hour for free users |
| `PREMIUM_TIER_UPLOAD_RATE_REQUESTS` | `10` | Uploads per hour for premium users |
| `LOGIN_RATE_LIMIT` | `5/15minutes` | Max login attempts per IP |
| `REGISTER_RATE_LIMIT` | `3/hour` | Max registrations per IP |

#### ClamAV & Security

| Variable | Default | Description |
|---|---|---|
| `CLAMAV_ENABLED` | `True` | Set to `False` in local dev without ClamAV running |
| `CLAMAV_HOST` | `localhost` | ClamAV daemon host |
| `CLAMAV_PORT` | `3310` | ClamAV daemon port |

#### Observability (Optional)

| Variable | Description |
|---|---|
| `SENTRY_DSN` | Sentry DSN for error tracking and performance monitoring |

---

### Frontend — `Frontend/.env`

Copy `Frontend/.env.example`.

| Variable | Description |
|---|---|
| `VITE_API_BASE_URL` | Backend URL for production builds (e.g. `https://api.quillara.app`). **Leave empty in local dev** — requests go through the Vite proxy. |
| `VITE_SENTRY_DSN` | Sentry DSN for frontend error tracking (optional) |
| `VITE_POSTHOG_KEY` | PostHog project API key for product analytics (optional) |
| `VITE_POSTHOG_HOST` | PostHog host (default: `https://us.i.posthog.com`) |

---

## Database Migrations

Migrations are managed with [Alembic](https://alembic.sqlalchemy.org/).

```bash
cd Server

# Apply all pending migrations
alembic upgrade head

# Check which migration the database is at
alembic current

# Create a new migration (after changing SQLAlchemy models)
alembic revision --autogenerate -m "describe your change"

# Roll back one migration
alembic downgrade -1
```

Migrations run automatically when using docker-compose.

---

## Running Tests

```bash
cd Server
source .venv/bin/activate

# Run the full test suite
pytest tests/ -v

# Run a specific test file
pytest tests/test_auth.py -v

# Run with coverage
pytest tests/ --cov=app --cov-report=term-missing
```

Tests use an in-memory SQLite database and do not require a running PostgreSQL instance. All external services (Redis, ClamAV, R2) are mocked or bypassed in the test environment.

---

## Project Structure

```
Quillara/
├── docker-compose.yml          # Full-stack local orchestration
│
├── Server/                     # FastAPI backend + ARQ worker
│   ├── app/
│   │   ├── api/
│   │   │   └── v1/
│   │   │       ├── auth.py         # Authentication endpoints
│   │   │       ├── uploads.py      # Document upload & management
│   │   │       ├── chat.py         # Chat sessions & streaming
│   │   │       ├── admin.py        # Admin metrics
│   │   │       └── router.py       # Route registration
│   │   ├── core/
│   │   │   ├── security.py         # JWT, password hashing, auth dependency
│   │   │   ├── csrf.py             # CSRF double-submit middleware
│   │   │   ├── file_validator.py   # MIME + ClamAV validation
│   │   │   ├── rate_limiter.py     # Sliding-window Redis rate limiter
│   │   │   └── storage.py          # Cloudflare R2 operations
│   │   ├── models/                 # SQLAlchemy ORM models
│   │   ├── schemas/                # Pydantic request/response schemas
│   │   ├── processing/
│   │   │   ├── splitter.py         # Document section detection
│   │   │   ├── chunker.py          # Semantic text chunking
│   │   │   ├── embedder.py         # Sentence Transformer embeddings
│   │   │   ├── summarizer.py       # Claude section summarisation
│   │   │   ├── retriever.py        # pgvector RAG retrieval
│   │   │   ├── url_resolver.py     # arXiv / DOI / direct PDF fetcher
│   │   │   └── paper_discovery.py  # Semantic Scholar related papers
│   │   ├── db/                     # Database session management
│   │   ├── middleware/             # Logging & metrics middleware
│   │   ├── config.py               # Pydantic settings
│   │   ├── main.py                 # FastAPI application factory
│   │   └── worker.py               # ARQ worker configuration & tasks
│   ├── alembic/
│   │   └── versions/               # Database migration files
│   ├── tests/                      # pytest test suite
│   ├── requirements.txt
│   └── Dockerfile
│
├── Frontend/                   # React SPA
│   ├── src/
│   │   ├── api/                    # Axios API clients
│   │   ├── components/             # Reusable UI components
│   │   ├── hooks/                  # React Query hooks (useAuth, useUploads, useChat)
│   │   ├── pages/                  # Route-level page components
│   │   ├── store/                  # Client-side auth state
│   │   ├── types/                  # TypeScript type definitions
│   │   └── lib/                    # Utilities & monitoring init
│   ├── public/
│   ├── vite.config.ts
│   ├── package.json
│   └── Dockerfile
│
└── docs/                       # MkDocs project documentation
```

---

## API Reference

When running with `DEBUG=True`, interactive API documentation is available at:

- **Swagger UI** — `http://localhost:8000/api/docs`
- **ReDoc** — `http://localhost:8000/api/redoc`

### Key Endpoints

| Method | Path | Description |
|---|---|---|
| `POST` | `/api/v1/auth/register` | Create account (sends verification email) |
| `GET` | `/api/v1/auth/verify-email` | Consume email verification token |
| `POST` | `/api/v1/auth/resend-verification` | Re-send verification email |
| `POST` | `/api/v1/auth/login` | Sign in (sets HttpOnly cookie; requires verified email) |
| `POST` | `/api/v1/auth/logout` | Sign out |
| `GET` | `/api/v1/auth/me` | Current user info |
| `POST` | `/api/v1/uploads` | Upload a document |
| `POST` | `/api/v1/uploads/from-url` | Import from arXiv / DOI / URL |
| `GET` | `/api/v1/uploads` | List documents |
| `DELETE` | `/api/v1/uploads/{id}` | Delete a document |
| `POST` | `/api/v1/chat/sessions` | Create a chat session |
| `GET` | `/api/v1/chat/sessions` | List sessions |
| `POST` | `/api/v1/chat/sessions/{id}/messages` | Send message (SSE stream) |
| `GET` | `/healthz` | Liveness probe |
| `GET` | `/readyz` | Readiness probe (DB + Redis) |

---

## Deployment

### AWS (EC2 + RDS + S3 + CloudFront)

See `deploy/` for the full deployment guide.

**Infrastructure:**
- EC2 t2.micro — API + Worker + Redis (Docker Compose)
- RDS db.t2.micro — PostgreSQL with pgvector
- S3 + CloudFront — React SPA hosting
- Nginx + Let's Encrypt — reverse proxy with SSL

**Quick deploy:**

```bash
# 1. Provision EC2
sudo bash deploy/setup-ec2.sh api.yourdomain.com your@email.com

# 2. Clone and configure
cd /opt/quillara
git clone https://github.com/Lord-Selasi/Quillara .
cp deploy/.env.aws.example .env.production
nano .env.production

# 3. Start
docker compose -f docker-compose.aws.yml up -d

# 4. Deploy frontend
bash deploy/deploy-frontend.sh
```

---

## Security

| Concern | Mitigation |
|---|---|
| Password storage | Argon2 hashing via Passlib |
| Session tokens | Short-lived JWTs in HttpOnly, Secure, SameSite=Strict cookies |
| CSRF | Custom double-submit cookie middleware |
| Session invalidation | Token versioning — password change invalidates all sessions |
| Brute force | Sliding-window Redis rate limiter on login (5 attempts / 15 min) |
| Account enumeration | Verification and password reset endpoints always return 200 |
| Email verification | New accounts blocked from login until email confirmed (SHA-256 token, 24h TTL) |
| File uploads | Magic-byte MIME detection + structural parsing + ClamAV scan |
| SSRF (URL import) | DNS resolution validated against private IP ranges before fetch; redirect hops re-validated |
| SQL injection | SQLAlchemy ORM with parameterised queries throughout |
| Clickjacking | `X-Frame-Options: DENY` + `frame-ancestors 'none'` CSP directive |
| Transport | HSTS enforced in production (`COOKIE_SECURE=True`) |
| Secrets | No secrets in source; all via environment variables |

---

## License

Proprietary — all rights reserved. See [LICENSE](LICENSE) for details.
