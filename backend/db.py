"""
Cinephilia — shared Postgres helpers.

DATABASE_URL must be set (backend/.env locally, env vars on Render / GitHub Actions).
"""

import os
import threading
from contextlib import contextmanager

import psycopg2
from psycopg2.pool import ThreadedConnectionPool
from dotenv import load_dotenv

load_dotenv(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".env"))


def database_url() -> str:
    url = os.getenv("DATABASE_URL", "").strip()
    if not url:
        raise RuntimeError("DATABASE_URL is not set. Add it to backend/.env or the environment.")
    # Supabase transaction pooler (6543) drops session-level SET commands;
    # the session pooler on 5432 supports them (we rely on SET hnsw.ef_search).
    return url.replace(":6543/", ":5432/")


def connect(statement_timeout_ms: int = 300_000):
    return psycopg2.connect(
        database_url(),
        connect_timeout=30,
        options=f"-c statement_timeout={statement_timeout_ms}",
    )


_pool = None
_pool_lock = threading.Lock()


@contextmanager
def pooled():
    """Borrow a connection from a small process-wide pool (used by the API)."""
    global _pool
    if _pool is None:
        with _pool_lock:
            if _pool is None:
                _pool = _make_pool()
    conn = _pool.getconn()
    broken = False
    try:
        yield conn
        conn.commit()
    except (psycopg2.OperationalError, psycopg2.InterfaceError):
        broken = True  # dropped by the server/pooler: discard instead of reusing
        raise
    except Exception:
        conn.rollback()
        raise
    finally:
        _pool.putconn(conn, close=broken or bool(conn.closed))


def _make_pool():
    return ThreadedConnectionPool(
            2, int(os.getenv("DB_POOL_SIZE", "6")),
            database_url(), connect_timeout=30,
            options="-c statement_timeout=20000",
            keepalives=1, keepalives_idle=30, keepalives_interval=10, keepalives_count=3,
        )


def get_state(cur, key, default=None):
    cur.execute("select value from sync_state where key = %s", (key,))
    row = cur.fetchone()
    return row[0] if row else default


def set_state(cur, key, value):
    cur.execute(
        "insert into sync_state (key, value) values (%s, %s) "
        "on conflict (key) do update set value = excluded.value",
        (key, str(value)),
    )
