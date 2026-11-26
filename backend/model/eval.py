"""
Offline evaluation: hybrid recommender vs the old TF-IDF approach.

  * overlap@30 against TMDB's own /movie/{id}/recommendations, for the N most-voted movies
  * sanity checks: query -> titles we expect on the results page (title matches + recs)
  * --tune: grid-search the re-ranking weights and MMR lambda on the same sample

Usage: python -m model.eval [--sample 60] [--tune]
Needs DATABASE_URL, TMDB_API_KEY and scikit-learn (requirements-batch.txt).
"""

import argparse
import itertools

import numpy as np

import db
from ingest.tmdb import TMDB
from model import recommend as R
from model.text import embed_text

CHECKS = {
    "Inception": ["Interstellar", "The Prestige", "Shutter Island", "Tenet", "The Matrix"],
    "Toy Story": ["Toy Story 2", "Monsters, Inc.", "Finding Nemo", "Up", "Inside Out"],
    "The Godfather": ["The Godfather Part II", "Goodfellas", "Scarface", "Casino"],
    "Mad Max: Fury Road": ["Mad Max", "Furiosa: A Mad Max Saga", "Dune", "The Road Warrior"],
    "Spirited Away": ["Princess Mononoke", "Howl's Moving Castle", "My Neighbor Totoro"],
    "astronauts travel through a wormhole to find a new home for humanity":
        ["Interstellar", "Ad Astra", "The Martian", "Gravity", "Sunshine", "Event Horizon"],
    "a crew of thieves plans an elaborate casino heist":
        ["Ocean's Eleven", "Ocean's Twelve", "Ocean's Thirteen", "Ocean's Eight", "21", "Now You See Me"],
}


class TfidfBaseline:
    """Approximation of the previous model: TF-IDF over the movie text + genre/rating/popularity."""

    def __init__(self, cur):
        from sklearn.feature_extraction.text import TfidfVectorizer
        cols = ["id", "title", "genres", "director", "cast_names", "keywords", "tagline", "overview",
                "vote_average", "popularity"]
        cur.execute(f"select {', '.join(cols)} from catalog where embedding is not null")
        self.rows = [dict(zip(cols, r)) for r in cur.fetchall()]
        self.index = {r["id"]: i for i, r in enumerate(self.rows)}
        self.matrix = TfidfVectorizer(stop_words="english", min_df=2).fit_transform(
            embed_text(r) for r in self.rows)
        self.rating = np.array([(r["vote_average"] or 0) / 10 for r in self.rows])
        pop = np.array([r["popularity"] or 0 for r in self.rows], dtype=float)
        self.pop = pop / max(pop.max(), 1e-9)
        self.genres = [set(r["genres"] or []) for r in self.rows]

    def recommend(self, movie_id, k=30):
        i = self.index[movie_id]
        sim = (self.matrix @ self.matrix[i].T).toarray().ravel()
        g = self.genres[i]
        genre = np.array([len(g & s) / len(g) if g else 0 for s in self.genres])
        final = 0.6 * sim + 0.3 * genre + 0.05 * self.rating + 0.05 * self.pop
        final[i] = -1
        return [self.rows[j]["id"] for j in np.argsort(-final)[:k]]


def load_cases(cur, tmdb, sample, catalog_ids):
    """[(seed_row, candidate_rows, truth_ids)] — candidates fetched once, re-scored per config."""
    cur.execute(f"select {R.FIELDS}, embedding::text from catalog where embedding is not null "
                "order by vote_count desc limit %s", (sample,))
    seeds = [dict(zip(R.FIELD_NAMES + ["embedding"], r), match=1.0) for r in cur.fetchall()]
    cases = []
    for seed in seeds:
        truth = {m["id"] for m in tmdb.paged(f"/movie/{seed['id']}/recommendations", max_pages=2)}
        truth &= catalog_ids
        if len(truth) < 5:
            continue
        cands = R.neighbours(cur, R.seed_vector([seed]), {seed["id"]}, with_vectors=True)
        for c in cands:
            c["vec"] = R.from_pg(c["embedding"])  # parse once, reused by every config
        conn_reset(cur)
        cases.append((seed, cands, truth))
    return cases


def conn_reset(cur):
    cur.connection.rollback()  # end the read transaction (resets SET LOCALs)


def overlap(cases, weights, lam):
    scores = []
    for seed, cands, truth in cases:
        cs = [dict(c) for c in cands]
        R.score(cs, [seed], weights)
        got = {c["id"] for c in R.mmr(cs, lam=lam)}
        scores.append(len(got & truth) / min(30, len(truth)))
    return float(np.mean(scores))


def tune(cases):
    grid = []
    for cos, genre, people, rating, pop in itertools.product(
            [0.4, 0.55, 0.7], [0.1, 0.2, 0.3], [0.0, 0.1, 0.2], [0.05, 0.1], [0.05, 0.1, 0.2]):
        w = {"cos": cos, "genre": genre, "people": people, "rating": rating, "pop": pop}
        for lam in (0.7, 0.85, 1.0):
            grid.append((overlap(cases, w, lam), lam, w))
    grid.sort(key=lambda g: -g[0])
    print(f"\nTop configurations of {len(grid)} (overlap@30):")
    for score, lam, w in grid[:10]:
        print(f"  {score:.3f}  lambda={lam}  {w}")
    return grid[0]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--sample", type=int, default=60)
    ap.add_argument("--tune", action="store_true")
    args = ap.parse_args()

    tmdb = TMDB()
    with db.connect() as conn, conn.cursor() as cur:
        baseline = TfidfBaseline(cur)
        cases = load_cases(cur, tmdb, args.sample, set(baseline.index))

        current = overlap(cases, R.WEIGHTS_SEEDED, R.MMR_LAMBDA)
        tfidf = np.mean([len(set(baseline.recommend(s["id"])) & t) / min(30, len(t)) for s, _, t in cases])
        print(f"\noverlap@30 vs TMDB recommendations ({len(cases)} movies, catalog={len(baseline.rows)})")
        print(f"  hybrid (current settings): {current:.3f}")
        print(f"  tfidf baseline           : {tfidf:.3f}")

        if args.tune:
            best, lam, w = tune(cases)
            print(f"\nBest: {best:.3f} (lambda={lam}, weights={w})  vs tfidf {tfidf:.3f}")

        print("\nSanity checks (expected titles on the results page):")
        passed = 0
        for query, expected in CHECKS.items():
            matches, recs = R.recommend(cur, query)
            conn_reset(cur)
            got = {r["title"] for r in matches + recs}
            hits = [t for t in expected if t in got]
            ok = len(hits) >= 2
            passed += ok
            print(f"  [{'PASS' if ok else 'FAIL'}] {query!r}: {len(hits)}/{len(expected)} {hits}")
        print(f"\n{passed}/{len(CHECKS)} checks passed")


if __name__ == "__main__":
    main()
