-- ===========================================================================
-- Cinephilia — PostgreSQL schema (idempotent; safe to re-run)
-- Run in the Supabase SQL editor, or: python -m ingest.migrate
--
-- The catalog lives in `catalog`. The old `movies` table is left untouched so
-- the currently deployed API keeps working; once the new API is live and
-- `python -m ingest.migrate_legacy` has copied it over, drop it manually:
--     drop table movies;
-- ===========================================================================

create extension if not exists vector;
create extension if not exists pg_trgm;

create table if not exists catalog (
    id                   integer primary key,          -- TMDB id
    imdb_id              text,
    title                text not null,
    original_title       text,
    original_language    text,
    overview             text,
    tagline              text,
    release_date         date,
    runtime              integer,
    popularity           real,
    vote_average         real,
    vote_count           integer,
    genres               text[] not null default '{}',
    keywords             text[] not null default '{}',
    cast_names           text[] not null default '{}', -- top 10 billed
    director             text,
    writers              text[] not null default '{}',
    production_companies text[] not null default '{}',
    poster_path          text,
    backdrop_path        text,
    content_hash         text,                         -- hash of the embedding text
    embedding            halfvec(384),                 -- all-MiniLM-L6-v2, L2-normalised
    embedded_at          timestamptz,
    fetched_at           timestamptz,                  -- last full fetch from TMDB (null = legacy copy)
    updated_at           timestamptz not null default now()
);

create index if not exists catalog_title_trgm   on catalog using gin (lower(title) gin_trgm_ops);
create index if not exists catalog_popularity   on catalog (popularity desc);
create index if not exists catalog_vote         on catalog (vote_count, vote_average desc);
create index if not exists catalog_needs_embed  on catalog (id) where embedding is null;
create index if not exists catalog_embedding    on catalog using hnsw (embedding halfvec_cosine_ops);

-- Key/value bookkeeping for the nightly sync (e.g. last_sync date)
create table if not exists sync_state (
    key   text primary key,
    value text not null
);

-- Watchlist table (used by the frontend)
create table if not exists watchlist (
  id          uuid primary key default gen_random_uuid(),
  user_id     text not null,
  movie_title text not null,
  movie       jsonb not null,
  saved_at    timestamptz default now(),
  unique (user_id, movie_title)
);

-- RLS on with no policies: the public anon key (shipped to browsers for sign-in) can't
-- touch it. The backend uses the service-role key, which bypasses RLS.
alter table watchlist enable row level security;
drop policy if exists "allow_all" on watchlist;

-- Accounts (Supabase Auth). One row per user: tastes chosen at sign-up.
-- RLS on with no policies: only the backend (direct Postgres) can read or write it.
create table if not exists profiles (
    user_id      uuid primary key references auth.users(id) on delete cascade,
    genres       text[] not null default '{}',
    interests    text[] not null default '{}',
    seed_ids     integer[] not null default '{}',
    onboarded_at timestamptz,
    updated_at   timestamptz not null default now()
);
alter table profiles enable row level security;
