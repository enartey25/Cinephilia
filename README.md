# Cinephilia

Movie recommendations from a TMDB-sourced catalogue that updates every night.

**Live:** https://watch-tower-ashy.vercel.app

*Formerly WatchTower, a TF-IDF recommender. Cinephilia replaces it with hybrid embedding search. Saved watchlists carry over through a one-time migration of the old browser keys.*

- **frontend/**: React + Vite (deployed on Vercel)
- **backend/**: FastAPI (deployed on Render), reading straight from Postgres (Supabase) with `pgvector` + `pg_trgm`
- **.github/workflows/**: nightly sync (03:00 UTC), a manual backfill, and an offline evaluation

## How recommendations work

1. The query is matched to titles with trigram fuzzy search, so typos still match ("intersteller" finds Interstellar). Queries that don't look like a title are embedded as free-text descriptions instead.
2. The 200 nearest neighbours are retrieved by `all-MiniLM-L6-v2` embeddings, which cover title, genres, director, cast, keywords and plot.
3. Candidates are re-ranked by cosine similarity, genre overlap, shared director or cast, Bayesian rating and log popularity.
4. The top 30 are returned. MMR diversification is built in, but tuning found any diversity penalty lowered agreement with TMDB, so it is off by default (`MMR_LAMBDA = 1.0`).

## Evaluation

`python -m model.eval` compares the hybrid model with a reconstruction of the old TF-IDF model, using overlap@30 against TMDB's own recommendations for the most-voted films, plus sanity checks such as *Inception* → *Interstellar*. After grid-searching the re-ranking weights (`--tune`), the hybrid model scores **0.373** against **0.365** for TF-IDF, up from 0.330 before tuning. It also handles typos and plain-language descriptions, which TF-IDF can't.

## Catalogue jobs (run from `backend/`, with `DATABASE_URL` and `TMDB_API_KEY` set)

| Command | What it does |
| --- | --- |
| `python -m ingest.migrate` | Create or upgrade the tables (idempotent) |
| `python -m ingest.migrate_legacy` | Copy the old `movies` table into `catalog` |
| `python -m ingest.backfill [--limit N] [--min-popularity P]` | Full, resumable load from TMDB's daily export |
| `python -m ingest.sync` | Incremental update since the last run |
| `python -m model.embed` | Embed new and changed rows |
| `python -m model.eval` | Compare the hybrid model with TF-IDF; run sanity checks |

Install `requirements-batch.txt` for these jobs. The API only needs `requirements.txt`.

GitHub Actions needs two repository secrets: `DATABASE_URL` and `TMDB_API_KEY`.
