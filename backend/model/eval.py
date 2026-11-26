"""
Offline evaluation: hybrid recommender vs the old TF-IDF approach.

  * overlap@30 against TMDB's own /movie/{id}/recommendations, for the N most-voted movies
  * hand-written sanity checks (query -> titles we expect somewhere in the top 30)

Usage: python -m model.eval [--sample 60]
Needs DATABASE_URL, TMDB_API_KEY and scikit-learn (requirements-batch.txt).
"""

import argparse

import numpy as np

import db
from ingest.tmdb import TMDB
from model.recommend import recommend, recommend_for_ids
from model.text import embed_text

CHECKS = {
    "Inception": ["Interstellar", "The Prestige", "Shutter Island", "Tenet", "The Matrix"],
    "Toy Story": ["Toy Story 2", "Monsters, Inc.", "Finding Nemo", "Up", "Inside Out"],
    "The Godfather": ["The Godfather Part II", "Goodfellas", "Scarface", "Casino"],
    "Mad Max: Fury Road": ["Mad Max", "Furiosa: A Mad Max Saga", "Dune", "The Road Warrior"],
    "Spirited Away": ["Princess Mononoke", "Howl's Moving Castle", "My Neighbor Totoro"],
    "a heist in space": ["Guardians of the Galaxy", "Ocean's Eleven", "Star Wars", "Rogue One: A Star Wars Story"],
}


class TfidfBaseline:
    """Approximation of the previous model: TF-IDF over the movie text + genre/rating/popularity."""

    def __init__(self, cur):
        from sklearn.feature_extraction.text import TfidfVectorizer
        cur.execute("select id, title, genres, director, cast_names, keywords, tagline, overview, "
                    "vote_average, popularity from catalog")
        cols = ["id", "title", "genres", "director", "cast_names", "keywords", "tagline", "overview",
                "vote_average", "popularity"]
        self.rows = [dict(zip(cols, r)) for r in cur.fetchall()]
        self.index = {r["id"]: i for i, r in enumerate(self.rows)}
        self.matrix = TfidfVectorizer(stop_words="english").fit_transform(embed_text(r) for r in self.rows)
        self.rating = np.array([(r["vote_average"] or 0) / 10 for r in self.rows])
        pop = np.array([r["popularity"] or 0 for r in self.rows], dtype=float)
        self.pop = pop / max(pop.max(), 1e-9)

    def recommend(self, movie_id, k=30):
        i = self.index[movie_id]
        sim = (self.matrix @ self.matrix[i].T).toarray().ravel()
        g = set(self.rows[i]["genres"] or [])
        genre = np.array([len(g & set(r["genres"] or [])) / len(g) if g else 0 for r in self.rows])
        final = 0.6 * sim + 0.3 * genre + 0.05 * self.rating + 0.05 * self.pop
        final[i] = -1
        return [self.rows[j]["id"] for j in np.argsort(-final)[:k]]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--sample", type=int, default=60)
    args = ap.parse_args()

    tmdb = TMDB()
    with db.connect() as conn, conn.cursor() as cur:
        cur.execute("select id, title from catalog where embedding is not null "
                    "order by vote_count desc limit %s", (args.sample,))
        sample = cur.fetchall()
        baseline = TfidfBaseline(cur)
        catalog_ids = set(baseline.index)

        hybrid_scores, tfidf_scores = [], []
        for mid, title in sample:
            truth = {m["id"] for m in tmdb.paged(f"/movie/{mid}/recommendations", max_pages=2)}
            truth &= catalog_ids
            if len(truth) < 5:
                continue
            denom = min(30, len(truth))
            hyb = {r["id"] for r in recommend_for_ids(cur, [mid])}
            tf = set(baseline.recommend(mid))
            hybrid_scores.append(len(hyb & truth) / denom)
            tfidf_scores.append(len(tf & truth) / denom)
            conn.rollback()  # end the read transaction (resets SET LOCALs)

        print(f"\noverlap@30 vs TMDB recommendations ({len(hybrid_scores)} movies)")
        print(f"  hybrid: {np.mean(hybrid_scores):.3f}")
        print(f"  tfidf : {np.mean(tfidf_scores):.3f}")

        print("\nSanity checks (expected titles found in top 30):")
        passed = 0
        for query, expected in CHECKS.items():
            _, recs = recommend(cur, query)
            conn.rollback()
            got = {r["title"] for r in recs}
            hits = [t for t in expected if t in got]
            ok = len(hits) >= 2
            passed += ok
            print(f"  [{'PASS' if ok else 'FAIL'}] {query!r}: {len(hits)}/{len(expected)} {hits}")
        print(f"\n{passed}/{len(CHECKS)} checks passed")


if __name__ == "__main__":
    main()
