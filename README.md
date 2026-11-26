<!-- readme-art:start -->
<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/readme/hero-dark.svg">
  <img src="assets/readme/hero-light.svg" width="100%" alt="Cinephilia: Search by title or mood, wander an endless Browse reel, or sign in for a feed tuned to your taste. The TMDB catalogue syncs every night.">
</picture>

<a href="https://cinephilia-movie.vercel.app"><img src="https://img.shields.io/badge/live-cinephilia--movie.vercel.app-eba648?style=for-the-badge&labelColor=120c0e" alt="live: cinephilia-movie.vercel.app"></a> <img src="https://img.shields.io/badge/status-live-eba648?style=for-the-badge&labelColor=120c0e" alt="status: live"> <img src="https://img.shields.io/badge/backend-FastAPI%20on%20Render-eba648?style=for-the-badge&labelColor=120c0e" alt="backend: FastAPI on Render"> <img src="https://img.shields.io/badge/db-Postgres%20%2B%20pgvector-eba648?style=for-the-badge&labelColor=120c0e" alt="db: Postgres + pgvector"> <img src="https://img.shields.io/badge/auth-Supabase-eba648?style=for-the-badge&labelColor=120c0e" alt="auth: Supabase"> <img src="https://img.shields.io/badge/frontend-React%20on%20Vercel-eba648?style=for-the-badge&labelColor=120c0e" alt="frontend: React on Vercel">

</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/readme/stats-dark.svg">
  <img src="assets/readme/stats-light.svg" width="100%" alt="0.373 overlap@30 with TMDB picks; 5 films pick at sign-up to seed your feed; 384 dimensions per film vector">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/readme/flow-dark.svg">
  <img src="assets/readme/flow-light.svg" width="100%" alt="How it works: Query → Embed → Retrieve → Re-rank → Your feed">
</picture>

<p align="center"><img src="https://skillicons.dev/icons?i=python,fastapi,postgres,supabase,react,vite,githubactions&theme=dark" alt="Built with: python, fastapi, postgres, supabase, react, vite, githubactions"></p>
<!-- readme-art:end -->

Movie recommendations from a TMDB catalogue that updates every night, presented like a repertory cinema's programme.

**Live:** https://cinephilia-movie.vercel.app

*Formerly WatchTower, a TF-IDF recommender. Cinephilia replaces it with hybrid embedding search. Saved watchlists carry over through a one-time migration of the old browser keys.*

## What you can do

- **Search by title or by mood.** Typos still match ("intersteller" finds *Interstellar*). Anything that isn't a title, such as "a heist in space", is treated as a description. Results read like a programme: three feature slips that each say why the film matched, then a typeset listing you can sort and filter by genre.
- **Browse an endless reel** of well-regarded films. It uses shuffled, seeded pagination, so scrolling never repeats, and films slide in from alternating sides.
- **Sign in for a feed of your own.** At sign-up, pick genres, interests and five films you love. The home page then shows *For you* and *Wildcard* reels built from your taste.
- **Spin the randomizer.** It picks from your interests, or from the whole well-rated catalogue if you choose *surprise me*.
- **Keep a watchlist.** It is grouped by decade, with undo, and it follows your account. Films you saved as a guest merge in when you first sign in.
- **Own your data.** You can download everything the app holds about you, or delete your account. A privacy policy, terms, and a cookie and storage policy are linked from every page.

## Project layout

- **frontend/**: React + Vite on Vercel. Uses Bodoni Moda and Libre Franklin (self-hosted, no Google Fonts), respects reduced motion, and handles cold starts with automatic retry and a warming banner.
- **backend/**: FastAPI on Render, reading straight from Postgres (Supabase) with `pgvector` and `pg_trgm`. Supabase Auth handles accounts, and the API verifies their JWTs (JWKS, or the legacy secret).
- **.github/workflows/**: nightly sync (03:00 UTC), a manual backfill, and an offline evaluation.

## How recommendations work

1. The query is matched to titles with trigram fuzzy search. Queries that don't look like a title are embedded as free-text descriptions instead.
2. The 200 nearest neighbours are retrieved by `all-MiniLM-L6-v2` embeddings, which cover title, genres, director, cast, keywords and plot. Vectors are only fetched for the few seed films that need them, which keeps each query light.
3. Candidates are re-ranked by cosine similarity, genre overlap, shared director or cast, Bayesian rating and log popularity.
4. The top 30 are returned. MMR diversification is built in, but tuning found any diversity penalty lowered agreement with TMDB, so it is off for search (`MMR_LAMBDA = 1.0`).

### Your feed

`model/feed.py` builds one **taste vector** per user from 72% the average of their five seed films' embeddings and 28% an embedding of their chosen interests and genres. It pulls the 360 nearest films with at least 30 votes and scores them with 0.58 × similarity, 0.17 × genre match, 0.15 × Bayesian rating and 0.10 × log popularity. Light MMR (λ = 0.8) stops one franchise taking over. Each feed is cached for 15 minutes and rebuilt when the profile changes. The randomizer draws from the top 80 of the feed, weighted towards the top.

## Evaluation

`python -m model.eval` compares the hybrid model with a reconstruction of the old TF-IDF model, using overlap@30 against TMDB's own recommendations for the most-voted films, plus sanity checks such as *Inception* → *Interstellar*. After grid-searching the re-ranking weights (`--tune`), the hybrid model scores **0.373** against **0.365** for TF-IDF, up from 0.330 before tuning. It also handles typos and plain-language descriptions, which TF-IDF can't.

## API

| Method | Path | What it does |
| --- | --- | --- |
| `POST` | `/api/recommend` | Search by title or description |
| `GET` | `/api/browse` | Endless, seeded shuffle of well-regarded films |
| `GET` | `/api/trending`, `/api/top-rated` | Home page strips |
| `GET` | `/api/films/search`, `/api/films/popular` | Film picker for onboarding |
| `GET` | `/api/options` | Genres and interests to choose from |
| `GET` `PUT` `DELETE` | `/api/me` | Read or update your profile, or delete your account |
| `GET` | `/api/me/export` | Download your data |
| `GET` | `/api/feed` | Your personal feed |
| `GET` | `/api/random` | Randomizer |
| `GET` `POST` `DELETE` | `/api/watchlist` | Your watchlist |
| `GET` | `/api/health` | Health check (cached) |

## Privacy and security

- The `profiles` and `watchlist` tables have row-level security on with no policies, so the public anon key shipped to browsers can't read or write them. Only the backend, connecting directly to Postgres, can.
- Passwords never touch the API. Supabase Auth handles them, and the backend only verifies signed tokens.
- `npm audit` is clean.

## Configuration

See `backend/.env.example` and `frontend/.env.example`. The backend needs `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_KEY` (service role) and `ALLOWED_ORIGINS`. The frontend needs `VITE_API_URL`, `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. Keep `WEB_CONCURRENCY=1` on a 512 MB host.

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
