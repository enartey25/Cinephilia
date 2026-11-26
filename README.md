<!-- readme-art:start -->
<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/readme/hero-dark.svg">
  <img src="assets/readme/hero-light.svg" width="100%" alt="Cinephilia: Type a film, even misspelled, or describe a mood, and get 30 ranked picks from a TMDB catalogue that syncs every night.">
</picture>

<a href="https://watch-tower-ashy.vercel.app"><img src="https://img.shields.io/badge/live-watch--tower--ashy.vercel.app-e2553f?style=for-the-badge&labelColor=120b0b" alt="live: watch-tower-ashy.vercel.app"></a> <img src="https://img.shields.io/badge/status-live-e2553f?style=for-the-badge&labelColor=120b0b" alt="status: live"> <img src="https://img.shields.io/badge/backend-FastAPI%20on%20Render-e2553f?style=for-the-badge&labelColor=120b0b" alt="backend: FastAPI on Render"> <img src="https://img.shields.io/badge/db-Postgres%20%2B%20pgvector-e2553f?style=for-the-badge&labelColor=120b0b" alt="db: Postgres + pgvector"> <img src="https://img.shields.io/badge/frontend-React%20on%20Vercel-e2553f?style=for-the-badge&labelColor=120b0b" alt="frontend: React on Vercel">

</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/readme/stats-dark.svg">
  <img src="assets/readme/stats-light.svg" width="100%" alt="0.373 overlap@30 with TMDB picks; 0.365 old TF-IDF model, same test; 384 dimensions per film vector">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/readme/flow-dark.svg">
  <img src="assets/readme/flow-light.svg" width="100%" alt="How it works: Query → Embed → Retrieve → Re-rank → Sync">
</picture>

<p align="center"><img src="https://skillicons.dev/icons?i=python,fastapi,postgres,react,vite,docker,githubactions&theme=dark" alt="Built with: python, fastapi, postgres, react, vite, docker, githubactions"></p>
<!-- readme-art:end -->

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
