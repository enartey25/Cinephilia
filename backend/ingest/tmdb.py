"""TMDB API client: pooled session, retries on 429/5xx, and a global rate limit."""

import os
import threading
import time
from concurrent.futures import ThreadPoolExecutor, as_completed

import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

API = "https://api.themoviedb.org/3"


class RateLimiter:
    """Simple thread-safe limiter: at most `rate` calls per second."""

    def __init__(self, rate: float):
        self.interval = 1.0 / rate
        self.lock = threading.Lock()
        self.next_at = 0.0

    def wait(self):
        with self.lock:
            now = time.monotonic()
            delay = self.next_at - now
            self.next_at = max(now, self.next_at) + self.interval
        if delay > 0:
            time.sleep(delay)


class TMDB:
    def __init__(self, key: str | None = None, rate: float = 35.0, workers: int = 16):
        key = (key or os.getenv("TMDB_API_KEY", "")).strip()
        if not key or key == "your_tmdb_key_here":
            raise RuntimeError("TMDB_API_KEY is not set. Get a free key at https://www.themoviedb.org/")
        self.workers = workers
        self.limiter = RateLimiter(rate)
        self.session = requests.Session()
        retry = Retry(total=6, backoff_factor=1.0, status_forcelist=(429, 500, 502, 503, 504),
                      allowed_methods=("GET",), respect_retry_after_header=True)
        self.session.mount("https://", HTTPAdapter(max_retries=retry, pool_maxsize=workers * 2))
        # v4 "read access tokens" are long JWTs; v3 keys are 32 hex chars.
        if key.startswith("eyJ"):
            self.session.headers["Authorization"] = f"Bearer {key}"
            self.params = {}
        else:
            self.params = {"api_key": key}

    def get(self, path: str, **params):
        self.limiter.wait()
        resp = self.session.get(f"{API}{path}", params={**self.params, **params}, timeout=20)
        if resp.status_code == 404:
            return None
        resp.raise_for_status()
        return resp.json()

    def movie(self, movie_id: int):
        return self.get(f"/movie/{movie_id}", append_to_response="keywords,credits")

    def movies(self, ids, on_progress=None):
        """Fetch full details for many ids in parallel; yields raw JSON dicts (skips failures)."""
        ids = list(ids)
        done = 0
        with ThreadPoolExecutor(max_workers=self.workers) as pool:
            futures = {pool.submit(self.movie, mid): mid for mid in ids}
            for fut in as_completed(futures):
                done += 1
                if on_progress and (done % 250 == 0 or done == len(ids)):
                    on_progress(done, len(ids))
                try:
                    data = fut.result()
                except Exception as exc:  # noqa: BLE001 — one bad id shouldn't stop a run
                    print(f"  ! movie {futures[fut]} failed: {exc}", flush=True)
                    continue
                if data:
                    yield data

    def paged(self, path: str, max_pages: int = 500, **params):
        """Iterate `results` across pages of a list endpoint."""
        page, total = 1, 1
        while page <= min(total, max_pages):
            data = self.get(path, page=page, **params) or {}
            total = data.get("total_pages", 0)
            yield from data.get("results", [])
            page += 1
