"""
Cinephilia FastAPI Backend
Run with: uvicorn main:app --reload --port 8000

Recommendations are served straight from Postgres (pgvector + pg_trgm), so the API holds
no catalog in memory and picks up movies added by the nightly sync without a redeploy.
"""

import os
import time

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse
from pydantic import BaseModel

import db
from model.recommend import FIELDS, FIELD_NAMES, recommend

_BASE_DIR = os.path.dirname(os.path.abspath(__file__))
load_dotenv(dotenv_path=os.path.join(_BASE_DIR, ".env"))

app = FastAPI(
    title="Cinephilia API",
    description="Hybrid semantic movie recommendation engine",
    version="2.0.0",
)

_raw_origins = os.getenv("ALLOWED_ORIGINS", "*")
ALLOWED_ORIGINS_LIST = [o.strip() for o in _raw_origins.split(",") if o.strip()] or ["*"]

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS_LIST,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------------------------------------------------------------------
# Supabase client for the watchlist (optional — disabled if keys not set)
# ---------------------------------------------------------------------------

SUPABASE_URL = os.getenv("SUPABASE_URL", "")
SUPABASE_KEY = os.getenv("SUPABASE_KEY", "")

_supabase = None
if SUPABASE_URL and SUPABASE_KEY and "your-project-ref" not in SUPABASE_URL:
    try:
        from supabase import create_client
        _supabase = create_client(SUPABASE_URL, SUPABASE_KEY)
        print("[CINEPHILIA] Supabase connected — watchlist persistence enabled.")
    except Exception as _sb_err:
        print(f"[CINEPHILIA] Supabase init failed: {_sb_err} — watchlist disabled.")
else:
    print("[CINEPHILIA] No Supabase credentials — watchlist endpoints disabled.")

# ---------------------------------------------------------------------------
# Serialisation
# ---------------------------------------------------------------------------

IMG = "https://image.tmdb.org/t/p"


def serialize_movie(row: dict) -> dict:
    release = row.get("release_date")
    return {
        "id":               row["id"],
        "title":            row.get("title") or row.get("original_title") or "",
        "overview":         row.get("overview") or "",
        "genres":           list(row.get("genres") or []),
        "director":         row.get("director"),
        "cast":             list(row.get("cast_names") or [])[:5],
        "vote_average":     round(float(row.get("vote_average") or 0), 1),
        "vote_count":       int(row.get("vote_count") or 0),
        "popularity":       round(float(row.get("popularity") or 0), 2),
        "release_year":     release.year if release else None,
        "tagline":          row.get("tagline") or "",
        "final_score":      round(float(row["final"]), 3) if row.get("final") is not None else None,
        "similarity_score": round(float(row["cos"]), 3) if row.get("cos") is not None else None,
        "poster_url":       f"{IMG}/w500{row['poster_path']}" if row.get("poster_path") else None,
        "backdrop_url":     f"{IMG}/w1280{row['backdrop_path']}" if row.get("backdrop_path") else None,
    }


def _list(sql: str, params=()) -> list[dict]:
    with db.pooled() as conn, conn.cursor() as cur:
        cur.execute(sql, params)
        return [serialize_movie(dict(zip(FIELD_NAMES, r))) for r in cur.fetchall()]


# Trending / top-rated are identical for every visitor; cache them briefly.
_cache: dict[str, tuple[float, list]] = {}
CACHE_SECONDS = 600


def _cached(key: str, fn):
    hit = _cache.get(key)
    if hit and time.time() - hit[0] < CACHE_SECONDS:
        return hit[1]
    value = fn()
    _cache[key] = (time.time(), value)
    return value


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------

class RecommendRequest(BaseModel):
    query: str


class WatchlistAddRequest(BaseModel):
    user_id: str
    movie: dict


@app.get("/", include_in_schema=False)
def root():
    return RedirectResponse(url="/docs")


@app.get("/api/health")
def health_check():
    try:
        with db.pooled() as conn, conn.cursor() as cur:
            cur.execute("select count(*), count(embedding) from catalog")
            total, embedded = cur.fetchone()
            last_sync = db.get_state(cur, "last_sync")
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Database unavailable: {exc}")
    return {
        "status":          "ok",
        "movies_loaded":   total,
        "movies_embedded": embedded,
        "model_ready":     embedded > 0,
        "last_sync":       last_sync,
    }


@app.post("/api/recommend")
def get_recommendations(req: RecommendRequest):
    query = req.query.strip()
    if not query:
        raise HTTPException(status_code=400, detail="Query cannot be empty.")
    if len(query) > 300:
        raise HTTPException(status_code=400, detail="Query is too long.")
    with db.pooled() as conn, conn.cursor() as cur:
        matches, recs = recommend(cur, query)
    return {
        "query":           query,
        "matches":         [serialize_movie(m) for m in matches],
        "recommendations": [serialize_movie(r) for r in recs],
    }


@app.get("/api/trending")
def get_trending(limit: int = Query(default=20, ge=1, le=50)):
    return {"results": _cached(f"trending:{limit}", lambda: _list(
        f"select {FIELDS} from catalog where poster_path is not null "
        "order by popularity desc nulls last limit %s", (limit,)))}


@app.get("/api/top-rated")
def get_top_rated(limit: int = Query(default=20, ge=1, le=50)):
    return {"results": _cached(f"top:{limit}", lambda: _list(
        f"select {FIELDS} from catalog where vote_count >= 1000 "
        "order by vote_average desc, vote_count desc limit %s", (limit,)))}


@app.get("/api/browse")
def browse(
    page: int = Query(default=0, ge=0, le=500),
    limit: int = Query(default=12, ge=1, le=30),
    seed: str = Query(default="cinephilia", max_length=32),
):
    """Endless, shuffled walk through well-regarded films. The same seed gives a stable
    order, so pages never repeat or skip while a visitor keeps scrolling."""
    rows = _list(
        f"select {FIELDS} from catalog "
        "where poster_path is not null and overview is not null and vote_count >= 150 "
        "order by md5(id::text || %s) limit %s offset %s",
        (seed, limit + 1, page * limit),
    )
    return {"results": rows[:limit], "has_more": len(rows) > limit, "page": page}


# ---------------------------------------------------------------------------
# Watchlist routes (Supabase-backed). Table definition lives in schema.sql.
# ---------------------------------------------------------------------------


@app.get("/api/watchlist")
def get_watchlist(user_id: str = Query(..., description="Anonymous device UUID")):
    """Fetch a user's watchlist from Supabase."""
    if _supabase is None:
        return {"watchlist": [], "supabase_enabled": False}
    try:
        result = (
            _supabase.table("watchlist")
            .select("movie, saved_at")
            .eq("user_id", user_id)
            .order("saved_at", desc=True)
            .execute()
        )
        return {"watchlist": result.data, "supabase_enabled": True}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Supabase error: {e}")


@app.post("/api/watchlist")
def add_to_watchlist(req: WatchlistAddRequest):
    """Add a movie to the user's watchlist."""
    if _supabase is None:
        raise HTTPException(status_code=503, detail="Supabase not configured.")
    try:
        _supabase.table("watchlist").upsert(
            {
                "user_id":     req.user_id,
                "movie_title": req.movie.get("title", ""),
                "movie":       req.movie,
            },
            on_conflict="user_id,movie_title",
        ).execute()
        return {"status": "added"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Supabase error: {e}")


@app.delete("/api/watchlist/{movie_title}")
def remove_from_watchlist(
    movie_title: str,
    user_id: str = Query(..., description="Anonymous device UUID"),
):
    """Remove a movie from the user's watchlist."""
    if _supabase is None:
        raise HTTPException(status_code=503, detail="Supabase not configured.")
    try:
        _supabase.table("watchlist").delete().eq("user_id", user_id).eq(
            "movie_title", movie_title
        ).execute()
        return {"status": "removed"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Supabase error: {e}")
