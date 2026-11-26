# Cinephilia

Movie recommendations from a TMDB-sourced catalogue that updates every night.

- **frontend/**: React + Vite (deployed on Vercel)
- **backend/**: FastAPI (deployed on Render), reading straight from Postgres (Supabase) with `pgvector` + `pg_trgm`
- **.github/workflows/**: nightly sync and a manual backfill

## How recommendations work

1. The query is matched to titles with trigram fuzzy search, so typos still match ("intersteller" finds Interstellar). Queries that don't look like a title are embedded as free-text descriptions instead.
2. The 200 nearest neighbours are retrieved by `all-MiniLM-L6-v2` embeddings, which cover title, genres, director, cast, keywords and plot.
3. Candidates are re-ranked by cosine similarity, genre overlap, shared director or cast, Bayesian rating and log popularity.
4. MMR diversifies the final 30 results.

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
