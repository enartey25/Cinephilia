"""Apply schema.sql (idempotent).  Usage: python -m ingest.migrate"""

import os

import db


def main():
    path = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "schema.sql")
    with open(path, encoding="utf-8") as fh, db.connect() as conn, conn.cursor() as cur:
        cur.execute(fh.read())
    print("Schema applied.")


if __name__ == "__main__":
    main()
