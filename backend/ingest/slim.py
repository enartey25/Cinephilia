"""Turn a raw TMDB /movie response into a compact catalog row, and decide what to keep."""

import os
from datetime import date, datetime, timedelta

MIN_VOTES = int(os.getenv("CATALOG_MIN_VOTES", "20"))
# New releases get in early (before they collect votes) if they're getting attention.
RECENT_DAYS = int(os.getenv("CATALOG_RECENT_DAYS", "180"))
RECENT_MIN_POPULARITY = float(os.getenv("CATALOG_RECENT_MIN_POPULARITY", "3"))

MAX_CAST = 10
MAX_KEYWORDS = 15
WRITER_JOBS = {"Screenplay", "Writer", "Story", "Novel"}


def _names(items, key="name", limit=None):
    out = [str(i.get(key)).strip() for i in (items or []) if i.get(key)]
    return out[:limit] if limit else out


def _date(value):
    try:
        return datetime.strptime(value, "%Y-%m-%d").date() if value else None
    except ValueError:
        return None


def slim(data: dict) -> dict | None:
    if not data or not data.get("id") or not data.get("title") or data.get("adult"):
        return None
    credits = data.get("credits") or {}
    cast = sorted(credits.get("cast") or [], key=lambda c: c.get("order", 999))
    crew = credits.get("crew") or []
    director = next((c.get("name") for c in crew if c.get("job") == "Director"), None)
    writers = list(dict.fromkeys(c["name"] for c in crew if c.get("job") in WRITER_JOBS and c.get("name")))

    return {
        "id": int(data["id"]),
        "imdb_id": data.get("imdb_id") or None,
        "title": data["title"].strip(),
        "original_title": (data.get("original_title") or "").strip() or None,
        "original_language": data.get("original_language") or None,
        "overview": (data.get("overview") or "").strip() or None,
        "tagline": (data.get("tagline") or "").strip() or None,
        "release_date": _date(data.get("release_date")),
        "runtime": data.get("runtime") or None,
        "popularity": float(data.get("popularity") or 0),
        "vote_average": float(data.get("vote_average") or 0),
        "vote_count": int(data.get("vote_count") or 0),
        "genres": _names(data.get("genres")),
        "keywords": _names((data.get("keywords") or {}).get("keywords"), limit=MAX_KEYWORDS),
        "cast_names": _names(cast, limit=MAX_CAST),
        "director": director,
        "writers": writers[:5],
        "production_companies": _names(data.get("production_companies"), limit=5),
        "poster_path": data.get("poster_path") or None,
        "backdrop_path": data.get("backdrop_path") or None,
    }


def keep(row: dict, today: date | None = None) -> bool:
    """Catalog admission rule: established films, plus buzzy new releases."""
    if not row or not row.get("overview"):
        return False
    if row["vote_count"] >= MIN_VOTES:
        return True
    today = today or date.today()
    released = row.get("release_date")
    return (
        released is not None
        and released >= today - timedelta(days=RECENT_DAYS)
        and row["popularity"] >= RECENT_MIN_POPULARITY
    )
