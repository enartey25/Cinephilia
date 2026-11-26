"""
One-time (resumable) full catalog load from TMDB's daily id export.

  python -m ingest.backfill                       # everything above the popularity floor
  python -m ingest.backfill --limit 500           # quick trial run
  python -m ingest.backfill --min-popularity 0.5  # go deeper (more rows, more storage)

Movies already fetched from TMDB are skipped, so re-running resumes where it stopped.
Rows are filtered by ingest.slim.keep (vote_count >= CATALOG_MIN_VOTES, or recent + popular).
"""

import argparse
import gzip
import io
import json
from datetime import date, timedelta

import requests

import db
from ingest.slim import keep, slim
from ingest.store import known_ids, upsert
from ingest.tmdb import TMDB

EXPORT_URL = "https://files.tmdb.org/p/exports/movie_ids_{:%m_%d_%Y}.json.gz"


def load_export():
    """Newest available export (published daily around 08:00 UTC). Returns [(id, popularity)]."""
    for back in range(5):
        day = date.today() - timedelta(days=back)
        resp = requests.get(EXPORT_URL.format(day), timeout=180)
        if resp.status_code != 200:
            continue
        print(f"Using TMDB export for {day}", flush=True)
        out = []
        with gzip.open(io.BytesIO(resp.content), "rt", encoding="utf-8") as fh:
            for line in fh:
                m = json.loads(line)
                if not m.get("adult") and not m.get("video"):
                    out.append((m["id"], float(m.get("popularity") or 0)))
        return out
    raise RuntimeError("Could not download a TMDB id export for the last 5 days.")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--min-popularity", type=float, default=1.0)
    ap.add_argument("--limit", type=int, default=0, help="max movies to fetch this run (0 = no limit)")
    ap.add_argument("--chunk", type=int, default=1000)
    args = ap.parse_args()

    tmdb = TMDB()
    export = load_export()
    candidates = sorted((m for m in export if m[1] >= args.min_popularity), key=lambda m: -m[1])
    print(f"{len(export)} ids in export, {len(candidates)} at popularity >= {args.min_popularity}")

    with db.connect() as conn, conn.cursor() as cur:
        have = known_ids(cur, only_fetched=True)
        todo = [mid for mid, _ in candidates if mid not in have]
        if args.limit:
            todo = todo[: args.limit]
        print(f"{len(have)} already fetched, {len(todo)} to fetch now", flush=True)

        kept = seen = 0
        for start in range(0, len(todo), args.chunk):
            ids = todo[start: start + args.chunk]
            rows = [r for r in (slim(d) for d in tmdb.movies(ids)) if keep(r)]
            upsert(cur, rows)
            conn.commit()  # commit per chunk so an interrupted run keeps its progress
            seen += len(ids)
            kept += len(rows)
            print(f"  {seen}/{len(todo)} fetched, {kept} kept", flush=True)

        if not db.get_state(cur, "last_sync"):
            db.set_state(cur, "last_sync", date.today().isoformat())
        cur.execute("select count(*), pg_size_pretty(pg_total_relation_size('catalog')) from catalog")
        count, size = cur.fetchone()
        conn.commit()
    print(f"Done. catalog = {count} movies, {size} on disk. Next: python -m model.embed")


if __name__ == "__main__":
    main()
