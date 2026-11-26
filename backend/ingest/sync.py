"""
Nightly incremental sync (run by .github/workflows/sync.yml).

 1. TMDB /movie/changes since last_sync -> re-fetch movies we already hold that changed
 2. /discover new releases and films that just crossed the vote threshold -> fetch unseen ones
 3. /movie/popular, now_playing, upcoming, top_rated (list data only) -> refresh popularity and votes
 4. store today's date as last_sync

Content changes clear the row's embedding, so run `python -m model.embed` afterwards.

Usage: python -m ingest.sync [--since YYYY-MM-DD] [--dry-run]
"""

import argparse
from datetime import date, timedelta

import db
from ingest.slim import MIN_VOTES, keep, slim
from ingest.store import known_ids, update_stats, upsert
from ingest.tmdb import TMDB


def changed_ids(tmdb, since: date, until: date) -> set[int]:
    """/movie/changes accepts at most a 14-day window, so walk the range in chunks."""
    out, start = set(), since
    while start <= until:
        end = min(start + timedelta(days=13), until)
        for item in tmdb.paged("/movie/changes", start_date=start.isoformat(), end_date=end.isoformat()):
            if not item.get("adult"):
                out.add(item["id"])
        start = end + timedelta(days=1)
    return out


def discover_ids(tmdb, since: date) -> set[int]:
    today = date.today()
    out = set()
    # New and upcoming releases that are drawing attention.
    for m in tmdb.paged("/discover/movie", max_pages=50, sort_by="popularity.desc", include_adult="false",
                        **{"primary_release_date.gte": (since - timedelta(days=30)).isoformat(),
                           "primary_release_date.lte": (today + timedelta(days=60)).isoformat()}):
        out.add(m["id"])
    # Films from the last two years that have just crossed the vote threshold.
    for m in tmdb.paged("/discover/movie", max_pages=50, sort_by="primary_release_date.desc",
                        include_adult="false",
                        **{"vote_count.gte": MIN_VOTES,
                           "primary_release_date.gte": (today - timedelta(days=730)).isoformat(),
                           "primary_release_date.lte": today.isoformat()}):
        out.add(m["id"])
    return out


def list_stats(tmdb):
    """(id, popularity, vote_average, vote_count) for the ~3,000 currently most relevant movies."""
    stats = {}
    for path, pages in (("/movie/popular", 100), ("/movie/now_playing", 10),
                        ("/movie/upcoming", 10), ("/movie/top_rated", 25)):
        for m in tmdb.paged(path, max_pages=pages):
            stats[m["id"]] = (m["id"], float(m.get("popularity") or 0),
                              float(m.get("vote_average") or 0), int(m.get("vote_count") or 0))
    return list(stats.values())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--since", type=date.fromisoformat)
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()

    tmdb = TMDB()
    today = date.today()
    with db.connect() as conn, conn.cursor() as cur:
        stored = db.get_state(cur, "last_sync")
        last = args.since or (date.fromisoformat(stored) if stored else today - timedelta(days=14))
        print(f"Syncing changes from {last} to {today}", flush=True)

        have = known_ids(cur)
        changed = changed_ids(tmdb, last, today) & have
        fresh = discover_ids(tmdb, last) - have
        print(f"{len(changed)} known movies changed, {len(fresh)} new candidates", flush=True)

        progress = lambda d, t: print(f"  fetched {d}/{t}", flush=True)  # noqa: E731
        fetched = [slim(d) for d in tmdb.movies(changed | fresh, progress)]
        rows = [r for r in fetched if r and (r["id"] in have or keep(r))]
        added = sum(1 for r in rows if r["id"] not in have)

        stats = [s for s in list_stats(tmdb) if s[0] in have]
        print(f"Upserting {len(rows)} rows ({added} new), refreshing stats for {len(stats)}", flush=True)
        if args.dry_run:
            print("Dry run: nothing written.")
            return
        upsert(cur, rows)
        update_stats(cur, stats)
        db.set_state(cur, "last_sync", today.isoformat())
        db.set_state(cur, "last_sync_added", added)
        conn.commit()
    print("Sync complete. Next: python -m model.embed")


if __name__ == "__main__":
    main()
