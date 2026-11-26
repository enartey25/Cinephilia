"""
Embed every catalog row whose embedding is missing (new rows, or rows whose text changed).

Usage: python -m model.embed [--batch 512]
"""

import argparse
import time

from psycopg2.extras import execute_values

import db
from model.embedder import embed, to_pg
from model.text import embed_text

FIELDS = ["id", "title", "genres", "director", "cast_names", "keywords", "tagline", "overview"]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--batch", type=int, default=512)
    args = ap.parse_args()

    started, total = time.time(), 0
    with db.connect() as conn, conn.cursor() as cur:
        while True:
            # Most popular first, so a partial run still covers the movies people search for.
            cur.execute(f"select {', '.join(FIELDS)} from catalog where embedding is null "
                        "order by popularity desc nulls last limit %s", (args.batch,))
            rows = [dict(zip(FIELDS, r)) for r in cur.fetchall()]
            if not rows:
                break
            vecs = embed([embed_text(r) for r in rows])
            execute_values(cur, """
                update catalog c set embedding = v.e::halfvec, embedded_at = now()
                from (values %s) as v(id, e) where c.id = v.id
            """, [(r["id"], to_pg(v)) for r, v in zip(rows, vecs)], page_size=args.batch)
            conn.commit()
            total += len(rows)
            print(f"  embedded {total} ({total / (time.time() - started):.0f}/s)", flush=True)
        if total:
            cur.execute("analyze catalog")
            conn.commit()
    print(f"Embedded {total} movies.")


if __name__ == "__main__":
    main()
