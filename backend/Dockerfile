# ============================================================
# Cinephilia Backend — Dockerfile
# ============================================================
FROM python:3.11-slim

WORKDIR /app

# Install system dependencies for numpy/pandas + curl (used by healthcheck)
RUN apt-get update && apt-get install -y --no-install-recommends \
    gcc g++ curl \
    && rm -rf /var/lib/apt/lists/*

# Install Python dependencies first (layer caching)
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Bake the query-embedding model into the image so cold starts don't download it
ENV FASTEMBED_CACHE=/app/.fastembed EMBED_THREADS=1
COPY model/embedder.py model/embedder.py
RUN python model/embedder.py

# Copy source
COPY . .

# Expose the API port
EXPOSE 8000

# Keep workers=1 on Render's free tier (512 MB RAM). The catalog lives in Postgres,
# but each worker lazily loads its own ONNX query encoder (~150 MB) for free-text searches.
CMD ["gunicorn", "main:app", "-k", "uvicorn.workers.UvicornWorker", "--workers", "1", "--bind", "0.0.0.0:8000", "--timeout", "120", "--graceful-timeout", "30"]
