# StudyAid

StudyAid is a web application that lets researchers upload thesis papers, receive AI-generated per-chapter summaries, and produce citations in standard academic formats.

---

## What it does

1. **Upload** — a user uploads a PDF, DOCX, or TXT thesis paper (max 25 MB).
2. **Process** — a background worker splits the document into chapters, cleans the text, embeds it for semantic search, and summarises each chapter individually using Claude Haiku.
3. **Read** — the user browses chapters one at a time with prev/next navigation and reads the AI summary for each.
4. **Cite** — the user fills in author metadata and generates a formatted citation (APA, MLA, Chicago, Harvard, IEEE, or Vancouver) ready to paste into their own research.

---

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 18, TypeScript, TanStack Query, Tailwind CSS |
| Backend API | FastAPI (Python 3.11) |
| Background jobs | ARQ (async Redis queue) |
| Database | PostgreSQL 15 + pgvector extension |
| File storage | Cloudflare R2 (S3-compatible) |
| Antivirus | ClamAV |
| Embeddings | `all-MiniLM-L6-v2` (sentence-transformers) |
| Summarisation | Anthropic Claude Haiku |
| Auth | JWT (HS256), Argon2 password hashing |

---

## Local development

### Prerequisites

- Python 3.11+
- Node 18+
- PostgreSQL 15 with the `pgvector` extension
- Redis
- ClamAV daemon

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
| `ANTHROPIC_API_KEY` | Yes | Anthropic API key for Claude Haiku |
| `R2_ACCOUNT_ID` | Yes | Cloudflare R2 account ID |
| `R2_ACCESS_KEY_ID` | Yes | R2 access key |
| `R2_SECRET_ACCESS_KEY` | Yes | R2 secret key |
| `R2_BUCKET_NAME` | Yes | R2 bucket name |
| `SENDGRID_API_KEY` | No | SendGrid key for password reset emails |
| `FRONTEND_URL` | No | Base URL for reset links (default: `http://localhost:5173`) |
| `DEBUG` | No | Enables verbose logging (default: `false`) |

!!! warning "Never commit `.env` to version control."
