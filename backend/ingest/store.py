"""Upserts into `catalog`. Rows whose embedding text changed get their embedding cleared,
so the next `python -m model.embed` run re-embeds exactly those rows."""

from psycopg2.extras import execute_values

from model.text import content_hash

COLUMNS = [
    "id", "imdb_id", "title", "original_title", "original_language", "overview", "tagline",
    "release_date", "runtime", "popularity", "vote_average", "vote_count", "genres", "keywords",
    "cast_names", "director", "writers", "production_companies", "poster_path", "backdrop_path",
]

_UPDATABLE = [c for c in COLUMNS if c != "id"]


def upsert(cur, rows: list[dict], from_tmdb: bool = True, batch: int = 500) -> int:
    if not rows:
        return 0
    # Deduplicate by id (last wins) — ON CONFLICT can't touch a row twice in one statement.
    rows = list({r["id"]: r for r in rows}.values())
    cols = COLUMNS + ["content_hash", "fetched_at"]
    fetched = "now()" if from_tmdb else "null"
    sql = f"""
        insert into catalog ({", ".join(cols)}) values %s
        on conflict (id) do update set
            {", ".join(f"{c} = excluded.{c}" for c in _UPDATABLE)},
            content_hash = excluded.content_hash,
            fetched_at   = coalesce(excluded.fetched_at, catalog.fetched_at),
            updated_at   = now(),
            embedding    = case when catalog.content_hash is distinct from excluded.content_hash
                                then null else catalog.embedding end,
            embedded_at  = case when catalog.content_hash is distinct from excluded.content_hash
                                then null else catalog.embedded_at end
    """
    template = "(" + ", ".join(["%s"] * len(COLUMNS)) + f", %s, {fetched})"
    values = [tuple(r.get(c) for c in COLUMNS) + (content_hash(r),) for r in rows]
    execute_values(cur, sql, values, template=template, page_size=batch)
    return len(rows)


def update_stats(cur, stats: list[tuple[int, float, float, int]]) -> None:
    """Cheap refresh of (id, popularity, vote_average, vote_count) for rows we already have."""
    if not stats:
        return
    execute_values(cur, """
        update catalog c set popularity = v.p, vote_average = v.va, vote_count = v.vc, updated_at = now()
        from (values %s) as v(id, p, va, vc) where c.id = v.id
    """, stats, template="(%s::int, %s::real, %s::real, %s::int)", page_size=1000)


def known_ids(cur, only_fetched: bool = False) -> set[int]:
    cur.execute("select id from catalog" + (" where fetched_at is not null" if only_fetched else ""))
    return {r[0] for r in cur.fetchall()}
