"""
Copy the old `movies` table (stringified TMDB lists) into `catalog`, so the new API has
data before the full backfill finishes. Copied rows are marked as not yet fetched, so the
backfill re-fetches them from TMDB (adding posters etc.).

Usage: python -m ingest.migrate_legacy
"""

import ast
import json

import db
from ingest.slim import MAX_CAST, MAX_KEYWORDS, WRITER_JOBS
from ingest.store import upsert


def _parse(text):
    if not text:
        return []
    for loader in (json.loads, ast.literal_eval):
        try:
            value = loader(text)
            return value if isinstance(value, list) else []
        except (ValueError, SyntaxError, TypeError):
            continue
    return []


def _names(items, limit=None):
    out = [i["name"] for i in items if isinstance(i, dict) and i.get("name")]
    return out[:limit] if limit else out


def convert(r: dict) -> dict:
    cast = sorted(_parse(r["cast_data"]), key=lambda c: c.get("order", 999))
    crew = _parse(r["crew"])
    return {
        "id": r["id"], "imdb_id": None, "title": r["title"], "original_title": r["original_title"],
        "original_language": r["original_language"], "overview": r["overview"] or None,
        "tagline": r["tagline"] or None, "release_date": r["release_date"], "runtime": r["runtime"],
        "popularity": float(r["popularity"] or 0), "vote_average": float(r["vote_average"] or 0),
        "vote_count": int(r["vote_count"] or 0),
        "genres": _names(_parse(r["genres"])),
        "keywords": _names(_parse(r["keywords"]), MAX_KEYWORDS),
        "cast_names": _names(cast, MAX_CAST),
        "director": next((c["name"] for c in crew if c.get("job") == "Director"), None),
        "writers": list(dict.fromkeys(c["name"] for c in crew if c.get("job") in WRITER_JOBS))[:5],
        "production_companies": _names(_parse(r["production_companies"]), 5),
        "poster_path": None, "backdrop_path": None,
    }


def main():
    with db.connect() as conn:
        read = conn.cursor(name="legacy")  # server-side cursor: streams rows, low memory
        read.itersize = 1000
        read.execute("""select id, title, original_title, original_language, overview, tagline,
                               release_date, runtime, popularity, vote_average, vote_count, genres,
                               keywords, production_companies, cast_data, crew from movies""")
        write = conn.cursor()
        total = 0
        while True:
            recs = read.fetchmany(1000)
            if not recs:
                break
            # A named cursor only gets its description after the first fetch.
            cols = [d[0] for d in read.description]
            total += upsert(write, [convert(dict(zip(cols, r))) for r in recs], from_tmdb=False)
            print(f"  copied {total}", flush=True)
        conn.commit()
    print(f"Copied {total} legacy movies into catalog. Next: python -m model.embed")


if __name__ == "__main__":
    main()
