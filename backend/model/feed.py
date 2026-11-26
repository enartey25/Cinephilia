"""
Personal feed and randomizer, built from a user's profile:
  * seed films they picked at sign-up (their embeddings' centroid),
  * the interests/genres they chose (embedded as a short description),
blended into one taste vector, then ranked with the same signals as search.
"""

import math
import random
import time

import numpy as np

from model.embedder import embed, from_pg
from model.recommend import FIELDS, FIELD_NAMES, bayes_rating, mmr, neighbours

FEED_POOL = 360          # candidates pulled per feed build
FEED_TTL = 15 * 60       # seconds a built feed is reused per user
_feeds: dict[str, tuple[float, str, list[dict]]] = {}


def taste_vector(cur, profile: dict) -> np.ndarray | None:
    parts, weights = [], []
    seeds = profile.get("seed_ids") or []
    if seeds:
        cur.execute("select embedding::text from catalog where id = any(%s) and embedding is not null", (seeds,))
        vecs = [from_pg(r[0]) for r in cur.fetchall()]
        if vecs:
            c = np.mean(vecs, axis=0)
            parts.append(c / max(np.linalg.norm(c), 1e-12))
            weights.append(0.72)
    words = list(profile.get("interests") or []) + list(profile.get("genres") or [])
    if words:
        parts.append(embed([f"Films about {', '.join(words)}."])[0])
        weights.append(0.28)
    if not parts:
        return None
    v = sum(w * p for w, p in zip(weights, parts))
    return v / max(np.linalg.norm(v), 1e-12)


def _score(cands: list[dict], genres: set[str]) -> None:
    max_pop = math.log1p(max((c["popularity"] or 0) for c in cands) or 1)
    for c in cands:
        g = set(c["genres"] or [])
        genre = (len(g & genres) / len(genres)) if genres else 0.0
        c["final"] = (0.58 * float(c["cos"]) + 0.17 * min(1.0, genre * 2)
                      + 0.15 * bayes_rating(c["vote_average"], c["vote_count"])
                      + 0.10 * math.log1p(c["popularity"] or 0) / max_pop)


def build_feed(cur, user_id: str, profile: dict) -> list[dict]:
    version = str(profile.get("updated_at"))
    hit = _feeds.get(user_id)
    if hit and hit[1] == version and time.time() - hit[0] < FEED_TTL:
        return hit[2]
    vec = taste_vector(cur, profile)
    if vec is None:
        return []
    cands = neighbours(cur, vec, set(profile.get("seed_ids") or []), n=FEED_POOL, with_vectors=True)
    cands = [c for c in cands if (c["vote_count"] or 0) >= 30]
    _score(cands, set(profile.get("genres") or []))
    ranked = mmr(cands, k=len(cands), lam=0.8)  # light variety so the feed doesn't stall on one franchise
    for c in ranked:
        c.pop("embedding", None)
    _feeds[user_id] = (time.time(), version, ranked)
    return ranked


def forget(user_id: str) -> None:
    _feeds.pop(user_id, None)


def random_pick(cur, feed: list[dict] | None, exclude: set[int]) -> dict | None:
    """From the feed (biased towards its top), or a surprise from the whole well-rated catalogue."""
    if feed:
        pool = [m for m in feed[:80] if m["id"] not in exclude] or feed[:80]
        weights = [1.0 / (1 + i / 12) for i in range(len(pool))]
        return random.choices(pool, weights=weights, k=1)[0]
    cur.execute(f"""
        select {FIELDS} from catalog
        where poster_path is not null and overview is not null and vote_count >= 150
          and not (id = any(%s))
        order by random() limit 1
    """, (list(exclude) or [0],))
    row = cur.fetchone()
    return dict(zip(FIELD_NAMES, row)) if row else None
