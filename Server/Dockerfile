# syntax=docker/dockerfile:1
FROM python:3.11-slim

RUN apt-get update && apt-get install -y \
    libmagic1 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# --- Heavy ML layer (cached separately) ---
# Install CPU-only PyTorch first so sentence-transformers does not pull
# in the full GPU wheel (~800 MB) as a transitive dependency.
RUN --mount=type=cache,id=s/47c9895d-fdf0-4c69-8412-dbeacd0b3aa9-/root/.cache/pip,target=/root/.cache/pip \
    pip install torch==2.2.2+cpu --index-url https://download.pytorch.org/whl/cpu

RUN --mount=type=cache,id=s/47c9895d-fdf0-4c69-8412-dbeacd0b3aa9-/root/.cache/pip,target=/root/.cache/pip \
    pip install sentence-transformers==2.7.0

# --- Remaining dependencies ---
COPY requirements.txt .
RUN --mount=type=cache,id=s/47c9895d-fdf0-4c69-8412-dbeacd0b3aa9-/root/.cache/pip,target=/root/.cache/pip \
    pip install -r requirements.txt

# Pre-download the embedding model at build time so containers start fast
ENV HF_HOME=/app/.cache/huggingface
RUN python -c "from sentence_transformers import SentenceTransformer; SentenceTransformer('all-MiniLM-L6-v2')"

COPY . .

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
