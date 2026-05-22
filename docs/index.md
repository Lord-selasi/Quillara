# Quillara

Quillara is an AI-powered research platform for processing, understanding, and discussing academic papers. Upload PDFs, ask questions across your entire library, identify research gaps, and get guidance from an AI research mentor — all in one place.

---

## What it does

1. **Upload** — upload a PDF, DOCX, or TXT paper (max 25 MB), or import directly from an arXiv URL, DOI, or any direct PDF link.
2. **Process** — a background worker splits the document into sections, cleans the text, generates vector embeddings for semantic search, and summarises each section using Claude Haiku.
3. **Chat** — three AI chat modes backed by your own library: RAG chat, gap analysis, and a research mentor.
4. **Cite** — generate formatted citations in APA, MLA, Chicago, Harvard, IEEE, or Vancouver with one click.

---

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 18, TypeScript, Vite, TanStack Query, Tailwind CSS |
| Backend API | FastAPI (Python 3.11) |
| Background jobs | ARQ (async Redis queue) |
| Database | PostgreSQL 16 + pgvector extension |
| File storage | Cloudflare R2 (S3-compatible) |
| Antivirus | ClamAV |
| Embeddings | `all-MiniLM-L6-v2` (sentence-transformers) |
| AI | Anthropic Claude (Haiku for summaries, configurable for chat) |
| Email | Resend (`noreply@quillara.org`) |
| Observability | Sentry + PostHog |

---

## Local development

### Prerequisites

- Python 3.11+
- Node 20+
- PostgreSQL 16 with the `pgvector` extension
- Redis
- ClamAV daemon (`CLAMAV_ENABLED=False` to skip in local dev)

### Backend

```bash
cd Server
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt

# Copy and fill in environment variables
cp .env.example .env

# Run migrations
alembic upgrade head

# Start the API
uvicorn app.main:app --reload

# Start the background worker (separate terminal)
arq app.worker.WorkerSettings
```

### Frontend

```bash
cd Frontend
npm install
npm run dev
```

The API is available at `http://localhost:8000` and the frontend at `http://localhost:5173`.

---

## Environment variables

| Variable | Required | Description |
|---|---|---|
| `SECRET_KEY` | Yes | JWT signing key (min 32 chars) |
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `REDIS_URL` | Yes | Redis connection string |
| `ANTHROPIC_API_KEY` | Yes | Anthropic API key for Claude |
| `R2_ACCOUNT_ID` | Yes | Cloudflare R2 account ID |
| `R2_ACCESS_KEY_ID` | Yes | R2 access key |
| `R2_SECRET_ACCESS_KEY` | Yes | R2 secret key |
| `R2_BUCKET_NAME` | Yes | R2 bucket name |
| `RESEND_API_KEY` | No | Resend key for verification and password reset emails |
| `EMAIL_FROM` | No | Sender address (default: `noreply@quillara.org`) |
| `FRONTEND_URL` | No | Base URL for email links (default: `http://localhost:5173`) |
| `EMAIL_VERIFICATION_EXPIRE_MINUTES` | No | Verification link TTL in minutes (default: `1440`) |
| `DEBUG` | No | Enables verbose logging and API docs (default: `false`) |

!!! warning "Never commit `.env` to version control."
