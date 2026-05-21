FROM python:3.11-slim
# cache-bust: 2026-05-06

RUN apt-get update && apt-get install -y \
    libmagic1 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# --- Heavy ML layer (cached separately) ---
# Pin numpy 1.x and scipy<1.14 BEFORE sentence-transformers so that
# scipy/sklearn pick up numpy-1.x-compatible wheels.  torch 2.2.x also
# requires numpy<2.0 for its internal tensor→numpy bridge.
RUN pip install --no-cache-dir "numpy==1.26.4" "scipy<1.14.0"

# CPU-only PyTorch — prevents the full GPU wheel (~800 MB) being pulled
# in as a sentence-transformers transitive dependency.
RUN pip install --no-cache-dir torch==2.2.2+cpu --index-url https://download.pytorch.org/whl/cpu

RUN pip install --no-cache-dir sentence-transformers==2.7.0

# --- Remaining dependencies ---
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Pre-download the embedding model at build time so containers start fast
ENV HF_HOME=/app/.cache/huggingface
RUN python -c "from sentence_transformers import SentenceTransformer; SentenceTransformer('all-MiniLM-L6-v2')"

COPY . .

RUN useradd -m -u 1001 appuser && chown -R appuser:appuser /app
USER appuser

EXPOSE 8000

CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
