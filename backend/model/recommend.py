"""
Hybrid recommender over the Postgres catalog.

  1. Resolve the query to "seed" movies by fuzzy title match (pg_trgm), or, if it doesn't
     look like a title, embed it as a free-text description.
  2. Pull the 200 nearest neighbours of the (weighted) seed embedding with pgvector HNSW.
  3. Re-rank: semantic cosine + genre overlap + shared director/cast + Bayesian rating
     + log popularity.
  4. Diversify with MMR so one franchise doesn't fill the whole list.

Nothing is held in API memory except, lazily, the small ONNX query encoder.
"""

import math

import numpy as np

from model.embedder import embed, from_pg, to_pg

N_CANDIDATES = 200
N_RESULTS = 30
N_MATCHES = 15
MMR_LAMBDA = 1.0   # tuned: any diversity penalty lowered overlap with TMDB (set <1 to diversify)
PRIOR_MEAN, PRIOR_VOTES = 6.5, 200     # Bayesian rating prior: C and m

WEIGHTS_SEEDED = {"cos": 0.55, "genre": 0.30, "people": 0.10, "rating": 0.10, "pop": 0.20}  # grid-searched (model.eval --tune)
WEIGHTS_TEXT = {"cos": 0.75, "genre": 0.0, "people": 0.0, "rating": 0.15, "pop": 0.10}

FIELDS = ("id, title, original_title, overview, tagline, release_date, genres, cast_names, "
          "director, vote_average, vote_count, popularity, poster_path, backdrop_path")
FIELD_NAMES = [f.strip() for f in FIELDS.split(",")]


# --------------------------------------------------------------------------- seeds

def find_title_matches(cur, query: str, limit: int = N_MATCHES) -> list[dict]:
    """Fuzzy title search. Returns rows with a `match` score in [0, ~1.5], best first."""
    q = query.lower().strip()
    cur.execute("set local pg_trgm.word_similarity_threshold = 0.45")
    cur.execute(f"""
        select {FIELDS}, embedding is not null as has_vec,
               word_similarity(%(q)s, lower(title)) + 0.5 * similarity(%(q)s, lower(title)) as match
        from catalog
        where %(q)s <%% lower(title)
        order by match desc, vote_count desc
        limit %(limit)s
    """, {"q": q, "limit": limit})
    cols = FIELD_NAMES + ["has_vec", "match"]
    return [dict(zip(cols, r)) for r in cur.fetchall()]


def attach_vectors(cur, rows: list[dict]) -> list[dict]:
    """Fetch embeddings only for the few rows that need them (seeds), not every match."""
    if not rows:
        return rows
    cur.execute("select id, embedding::text from catalog where id = any(%s) and embedding is not null",
                ([r["id"] for r in rows],))
    vecs = dict(cur.fetchall())
    for r in rows:
        r["embedding"] = vecs.get(r["id"])
    return [r for r in rows if r["embedding"]]


def looks_like_title(query: str, matches: list[dict]) -> bool:
    if not matches:
        return False
    best = matches[0]["match"]
    words = len(query.split())
    # Short queries tolerate typos ("intersteller"); longer ones ("a heist in space") are
    # treated as descriptions unless they closely match a whole title.
    if words <= 2:
        return best >= 0.6
    if words <= 4:
        return best >= 0.9
    return best >= 1.1


def seed_vector(seeds: list[dict]) -> np.ndarray:
    weights = np.array([s["match"] * math.log1p(s["vote_count"] or 0) + 1e-3 for s in seeds])
    vecs = np.stack([from_pg(s["embedding"]) for s in seeds])
    v = (weights[:, None] * vecs).sum(axis=0)
    return v / max(np.linalg.norm(v), 1e-12)


# --------------------------------------------------------------------------- ranking

def neighbours(cur, vec: np.ndarray, exclude: set[int], n: int = N_CANDIDATES,
               with_vectors: bool = False) -> list[dict]:
    """Nearest films. Vectors are only shipped back when MMR needs them (they're ~6 KB each as text)."""
    cur.execute("set local hnsw.ef_search = %s", (max(n, 40),))
    lit = to_pg(vec)
    cur.execute(f"""
        select {FIELDS}, {'embedding::text' if with_vectors else 'null'}, 1 - (embedding <=> %(v)s::halfvec) as cos
        from catalog where embedding is not null
        order by embedding <=> %(v)s::halfvec
        limit %(n)s
    """, {"v": lit, "n": n + len(exclude)})
    cols = FIELD_NAMES + ["embedding", "cos"]
    return [r for r in (dict(zip(cols, row)) for row in cur.fetchall()) if r["id"] not in exclude]


def bayes_rating(avg, votes) -> float:
    v = votes or 0
    return (v * (avg or 0) + PRIOR_VOTES * PRIOR_MEAN) / (v + PRIOR_VOTES) / 10.0


def score(cands: list[dict], seeds: list[dict], weights: dict) -> None:
    seed_genres = {g for s in seeds[:3] for g in (s["genres"] or [])}
    seed_people = {p for s in seeds[:3] for p in (s["cast_names"] or [])[:5]}
    seed_people |= {s["director"] for s in seeds[:3] if s["director"]}
    max_pop = math.log1p(max((c["popularity"] or 0) for c in cands) or 1)

    for c in cands:
        genres = set(c["genres"] or [])
        union = genres | seed_genres
        people = set((c["cast_names"] or [])[:5]) | ({c["director"]} if c["director"] else set())
        parts = {
            "cos": float(c["cos"]),
            "genre": len(genres & seed_genres) / len(union) if union else 0.0,
            "people": min(1.0, len(people & seed_people) / 2.0),
            "rating": bayes_rating(c["vote_average"], c["vote_count"]),
            "pop": math.log1p(c["popularity"] or 0) / max_pop,
        }
        c["final"] = sum(weights[k] * v for k, v in parts.items())


def mmr(cands: list[dict], k: int = N_RESULTS, lam: float = MMR_LAMBDA) -> list[dict]:
    if len(cands) <= 1 or lam >= 1.0:
        return sorted(cands, key=lambda c: -c["final"])[:k]
    k = min(k, len(cands))
    vecs = np.stack([c["vec"] if "vec" in c else from_pg(c["embedding"]) for c in cands])
    rel = np.array([c["final"] for c in cands])
    chosen: list[int] = []
    max_sim = np.zeros(len(cands))
    available = np.ones(len(cands), dtype=bool)
    for _ in range(k):
        mmr_score = np.where(available, lam * rel - (1 - lam) * max_sim, -np.inf)
        i = int(np.argmax(mmr_score))
        chosen.append(i)
        available[i] = False
        max_sim = np.maximum(max_sim, vecs @ vecs[i])
    return [cands[i] for i in chosen]


# --------------------------------------------------------------------------- entry points

def recommend_from_seeds(cur, seeds: list[dict], exclude: set[int] | None = None) -> list[dict]:
    exclude = (exclude or set()) | {s["id"] for s in seeds}
    cands = neighbours(cur, seed_vector(seeds), exclude, with_vectors=MMR_LAMBDA < 1.0)
    score(cands, seeds, WEIGHTS_SEEDED)
    return mmr(cands)


def recommend_for_ids(cur, ids: list[int]) -> list[dict]:
    cur.execute(f"select {FIELDS}, embedding::text from catalog where id = any(%s) "
                "and embedding is not null", (ids,))
    seeds = [dict(zip(FIELD_NAMES + ["embedding"], r), match=1.0) for r in cur.fetchall()]
    return recommend_from_seeds(cur, seeds) if seeds else []


def recommend(cur, query: str) -> tuple[list[dict], list[dict]]:
    """Returns (direct title matches, recommendations)."""
    matches = find_title_matches(cur, query)
    if looks_like_title(query, matches):
        seeds = [m for m in matches if m["has_vec"]]
        # Strong single-title hit ("Inception") -> seed on it alone; franchise-ish query
        # ("spider-man") -> seed on the best few matches.
        if matches[0]["match"] >= 1.3:
            seeds = seeds[:1]
        seeds = attach_vectors(cur, seeds[:5])
        if seeds:
            return matches, recommend_from_seeds(cur, seeds, exclude={m["id"] for m in matches})
        return matches, []

    cands = neighbours(cur, embed([query])[0], exclude=set(), with_vectors=MMR_LAMBDA < 1.0)
    score(cands, [], WEIGHTS_TEXT)
    return [], mmr(cands)
