"""
Cinephilia FastAPI Backend
Run with: uvicorn main:app --reload --port 8000

Recommendations are served straight from Postgres (pgvector + pg_trgm), so the API holds
no catalog in memory and picks up movies added by the nightly sync without a redeploy.
"""

import os
import random
import threading
import time

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, Field

import db
from auth import current_user, optional_user
from model import feed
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

app.add_middleware(GZipMiddleware, minimum_size=1000)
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
    user_id: str | None = None
    movie: dict


@app.get("/", include_in_schema=False)
def root():
    return RedirectResponse(url="/docs")


def _catalog_stats():
    with db.pooled() as conn, conn.cursor() as cur:
        cur.execute("select count(*), count(embedding) from catalog")
        total, embedded = cur.fetchone()
        return total, embedded, db.get_state(cur, "last_sync")


@app.get("/api/health")
def health_check():
    # Counting 55k+ rows on every ping was the slowest call in the API; cache it.
    try:
        total, embedded, last_sync = _cached("health", _catalog_stats)
    except Exception as exc:
        print(f"[CINEPHILIA] health check failed: {exc}")
        raise HTTPException(status_code=503, detail="Database unavailable.")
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
    ids = _eligible_ids()[:]
    random.Random(seed).shuffle(ids)          # stable per seed; no database-side sort
    chunk = ids[page * limit:(page + 1) * limit]
    return {"results": _rows_by_ids(chunk), "has_more": (page + 1) * limit < len(ids), "page": page}


# Films good enough to surface in Browse and Surprise me. Kept in memory (a few hundred KB)
# and refreshed every 30 minutes, so shuffling and random picks never sort the table.
_eligible = {"ts": 0.0, "ids": []}
_eligible_lock = threading.Lock()


def _eligible_ids() -> list[int]:
    if time.time() - _eligible["ts"] > 1800 or not _eligible["ids"]:
        with _eligible_lock:
            if time.time() - _eligible["ts"] > 1800 or not _eligible["ids"]:
                with db.pooled() as conn, conn.cursor() as cur:
                    cur.execute("select id from catalog where poster_path is not null "
                                "and overview is not null and vote_count >= 150 order by id")
                    _eligible["ids"] = [r[0] for r in cur.fetchall()]
                _eligible["ts"] = time.time()
    return _eligible["ids"]


def _rows_by_ids(ids: list[int]) -> list[dict]:
    if not ids:
        return []
    with db.pooled() as conn, conn.cursor() as cur:
        cur.execute(f"select {FIELDS} from catalog where id = any(%s)", (ids,))
        by_id = {r[0]: dict(zip(FIELD_NAMES, r)) for r in cur.fetchall()}
    return [serialize_movie(by_id[i]) for i in ids if i in by_id]



# ---------------------------------------------------------------------------
# Accounts: profile, onboarding, personal feed, randomizer
# ---------------------------------------------------------------------------

PROFILE_SQL = """
create table if not exists profiles (
    user_id      uuid primary key references auth.users(id) on delete cascade,
    genres       text[] not null default '{}',
    interests    text[] not null default '{}',
    seed_ids     integer[] not null default '{}',
    onboarded_at timestamptz,
    updated_at   timestamptz not null default now()
);
alter table profiles enable row level security;  -- no policies: unreachable via the public anon key
-- The watchlist used to allow everything to the anon key; close that now the key ships to browsers.
do $$ begin
  if to_regclass('public.watchlist') is not null then
    execute 'alter table watchlist enable row level security';
    execute 'drop policy if exists "allow_all" on watchlist';
  end if;
end $$;
"""

INTERESTS = [
    "Heists", "Time travel", "Space", "Coming of age", "Revenge", "Road trips",
    "Courtroom drama", "True stories", "Small towns", "Twist endings", "Slow burn",
    "Found family", "Survival", "Dystopia", "Love stories", "Sport", "Music",
    "Detectives", "Monsters", "Family secrets", "War", "Satire", "Animation for grown-ups", "Westerns",
]


@app.on_event("startup")
def warm_up():
    """Open DB connections, fill caches and load the query encoder before the first visitor."""
    def run():
        try:
            _eligible_ids()
            _cached("genres", _genres)
            _cached("health", _catalog_stats)
            from model.embedder import embed
            embed(["warm up"])
            print("[CINEPHILIA] Warm-up complete.")
        except Exception as exc:
            print(f"[CINEPHILIA] Warm-up skipped: {exc}")
    threading.Thread(target=run, daemon=True).start()


@app.on_event("startup")
def ensure_profiles_table():
    try:
        with db.pooled() as conn, conn.cursor() as cur:
            cur.execute(PROFILE_SQL)
    except Exception as exc:  # the API still serves guests if this fails
        print(f"[CINEPHILIA] Could not ensure profiles table: {exc}")


class ProfileIn(BaseModel):
    genres: list[str] = Field(default_factory=list, max_length=12)
    interests: list[str] = Field(default_factory=list, max_length=12)
    seed_ids: list[int] = Field(min_length=5, max_length=5)


def _genres() -> list[str]:
    with db.pooled() as conn, conn.cursor() as cur:
        cur.execute("select distinct unnest(genres) as g from catalog order by g")
        return [r[0] for r in cur.fetchall()]


def _profile(cur, uid: str) -> dict | None:
    cur.execute("select genres, interests, seed_ids, onboarded_at, updated_at from profiles where user_id = %s", (uid,))
    row = cur.fetchone()
    if not row:
        return None
    return dict(zip(["genres", "interests", "seed_ids", "onboarded_at", "updated_at"], row))


@app.get("/api/options")
def onboarding_options():
    """Genres and interest themes offered during sign-up."""
    return {"genres": _cached("genres", _genres), "interests": INTERESTS}


@app.get("/api/films/search")
def film_search(q: str = Query(min_length=1, max_length=100)):
    """Title search for the onboarding film picker."""
    from model.recommend import find_title_matches
    with db.pooled() as conn, conn.cursor() as cur:
        return {"results": [serialize_movie(m) for m in find_title_matches(cur, q, limit=12)]}


@app.get("/api/films/popular")
def film_popular(limit: int = Query(default=30, ge=1, le=60)):
    """Widely seen films to choose from during sign-up."""
    return {"results": _cached(f"pickable:{limit}", lambda: _list(
        f"select {FIELDS} from catalog where poster_path is not null and vote_count >= 3000 "
        "order by popularity desc limit %s", (limit,)))}


@app.get("/api/me")
def get_me(user: dict = Depends(current_user)):
    with db.pooled() as conn, conn.cursor() as cur:
        p = _profile(cur, user["sub"])
        seeds = []
        if p and p["seed_ids"]:
            cur.execute(f"select {FIELDS} from catalog where id = any(%s)", (p["seed_ids"],))
            seeds = [serialize_movie(dict(zip(FIELD_NAMES, r))) for r in cur.fetchall()]
    return {
        "email": user.get("email"),
        "profile": None if not p else {
            "genres": p["genres"], "interests": p["interests"], "seed_ids": p["seed_ids"],
            "seeds": seeds, "onboarded": p["onboarded_at"] is not None,
        },
    }


@app.put("/api/me")
def put_me(body: ProfileIn, user: dict = Depends(current_user)):
    known = set(_cached("genres", _genres))
    genres = [g for g in dict.fromkeys(body.genres) if g in known]
    interests = [i for i in dict.fromkeys(body.interests) if i in INTERESTS]
    seed_ids = list(dict.fromkeys(body.seed_ids))
    if len(seed_ids) != 5:
        raise HTTPException(400, "Pick five different films.")
    with db.pooled() as conn, conn.cursor() as cur:
        cur.execute("select count(*) from catalog where id = any(%s)", (seed_ids,))
        if cur.fetchone()[0] != 5:
            raise HTTPException(400, "One of those films isn't in the catalogue any more. Please pick another.")
        cur.execute("""
            insert into profiles (user_id, genres, interests, seed_ids, onboarded_at, updated_at)
            values (%s, %s, %s, %s, now(), now())
            on conflict (user_id) do update set genres = excluded.genres, interests = excluded.interests,
                seed_ids = excluded.seed_ids, onboarded_at = coalesce(profiles.onboarded_at, now()),
                updated_at = now()
        """, (user["sub"], genres, interests, seed_ids))
    feed.forget(user["sub"])
    return {"status": "saved"}


@app.get("/api/me/export")
def export_me(user: dict = Depends(current_user)):
    """Everything we hold about the signed-in user, as JSON (right of access / portability)."""
    with db.pooled() as conn, conn.cursor() as cur:
        p = _profile(cur, user["sub"])
    saved = []
    if _supabase is not None:
        try:
            saved = (_supabase.table("watchlist").select("movie, saved_at")
                     .eq("user_id", f"user:{user['sub']}").execute()).data
        except Exception as e:
            print(f"[CINEPHILIA] export watchlist failed: {e}")
            raise HTTPException(500, "Couldn't gather your data right now. Please try again.")
    return {
        "account": {"id": user["sub"], "email": user.get("email")},
        "profile": None if not p else {k: (v.isoformat() if hasattr(v, "isoformat") else v) for k, v in p.items()},
        "watchlist": saved,
        "exported_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
    }


@app.delete("/api/me")
def delete_me(user: dict = Depends(current_user)):
    """Permanently delete the account: tastes, saved films and the sign-in itself."""
    if _supabase is None:
        raise HTTPException(503, "Account deletion is unavailable right now. Please contact us.")
    uid = user["sub"]
    try:
        _supabase.table("watchlist").delete().eq("user_id", f"user:{uid}").execute()
        with db.pooled() as conn, conn.cursor() as cur:
            cur.execute("delete from profiles where user_id = %s", (uid,))
        _supabase.auth.admin.delete_user(uid)   # requires the service_role key
    except Exception as e:
        print(f"[CINEPHILIA] account deletion failed for {uid}: {e}")
        raise HTTPException(500, "We couldn't finish deleting your account. Please try again or contact us.")
    feed.forget(uid)
    return {"status": "deleted"}


@app.get("/api/feed")
def get_feed(page: int = Query(default=0, ge=0, le=100), limit: int = Query(default=12, ge=1, le=30),
             user: dict = Depends(current_user)):
    with db.pooled() as conn, conn.cursor() as cur:
        p = _profile(cur, user["sub"])
        if not p:
            raise HTTPException(409, "Finish setting up your tastes to get a feed.")
        items = feed.build_feed(cur, user["sub"], p)
    chunk = items[page * limit:(page + 1) * limit]
    return {"results": [serialize_movie(m) for m in chunk],
            "has_more": (page + 1) * limit < len(items), "page": page}


@app.get("/api/random")
def get_random(mode: str = Query(default="surprise", pattern="^(surprise|interests)$"),
               exclude: str = Query(default="", max_length=400),
               user: dict | None = Depends(optional_user)):
    seen = {int(x) for x in exclude.split(",") if x.strip().isdigit()}
    with db.pooled() as conn, conn.cursor() as cur:
        items = None
        if mode == "interests":
            if not user:
                raise HTTPException(401, "Sign in to spin from your interests.")
            p = _profile(cur, user["sub"])
            if not p:
                raise HTTPException(409, "Finish setting up your tastes first.")
            items = feed.build_feed(cur, user["sub"], p)
        pick = feed.random_pick(cur, items, seen) if items is not None else None
    if items is None:
        pool = [i for i in _eligible_ids() if i not in seen] or _eligible_ids()
        rows = _rows_by_ids([random.choice(pool)]) if pool else []
        if not rows:
            raise HTTPException(404, "Nothing left to pick from.")
        return {"result": rows[0], "mode": mode}
    if not pick:
        raise HTTPException(404, "Nothing left to pick from.")
    return {"result": serialize_movie(pick), "mode": mode}


# ---------------------------------------------------------------------------
# Watchlist routes (Supabase-backed). Table definition lives in schema.sql.
# Signed-in users are keyed by their account; guests by an anonymous device id.
# ---------------------------------------------------------------------------

def _owner(user: dict | None, guest_id: str | None) -> str:
    if user:
        return f"user:{user['sub']}"
    if not guest_id or guest_id.startswith("user:") or len(guest_id) > 64:
        raise HTTPException(400, "Missing or invalid device id.")
    return guest_id


@app.get("/api/watchlist")
def get_watchlist(user_id: str | None = Query(default=None, description="Anonymous device UUID (guests)"),
                  user: dict | None = Depends(optional_user)):
    if _supabase is None:
        return {"watchlist": [], "supabase_enabled": False}
    owner = _owner(user, user_id)
    try:
        result = (_supabase.table("watchlist").select("movie, saved_at")
                  .eq("user_id", owner).order("saved_at", desc=True).execute())
        return {"watchlist": result.data, "supabase_enabled": True}
    except Exception as e:
        print(f"[CINEPHILIA] watchlist read failed: {e}")
        raise HTTPException(status_code=500, detail="Couldn't load your season right now.")


@app.post("/api/watchlist")
def add_to_watchlist(req: WatchlistAddRequest, user: dict | None = Depends(optional_user)):
    if _supabase is None:
        raise HTTPException(status_code=503, detail="Saving is unavailable right now.")
    owner = _owner(user, req.user_id)
    try:
        _supabase.table("watchlist").upsert(
            {"user_id": owner, "movie_title": req.movie.get("title", ""), "movie": req.movie},
            on_conflict="user_id,movie_title",
        ).execute()
        return {"status": "added"}
    except Exception as e:
        print(f"[CINEPHILIA] watchlist write failed: {e}")
        raise HTTPException(status_code=500, detail="Couldn't save that film right now.")


@app.delete("/api/watchlist/{movie_title}")
def remove_from_watchlist(movie_title: str,
                          user_id: str | None = Query(default=None, description="Anonymous device UUID (guests)"),
                          user: dict | None = Depends(optional_user)):
    if _supabase is None:
        raise HTTPException(status_code=503, detail="Saving is unavailable right now.")
    owner = _owner(user, user_id)
    try:
        _supabase.table("watchlist").delete().eq("user_id", owner).eq("movie_title", movie_title).execute()
        return {"status": "removed"}
    except Exception as e:
        print(f"[CINEPHILIA] watchlist delete failed: {e}")
        raise HTTPException(status_code=500, detail="Couldn't remove that film right now.")
