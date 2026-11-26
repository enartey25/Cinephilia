import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Poster from '../components/Poster';
import SaveButton from '../components/SaveButton';
import FilmNote from '../components/FilmNote';
import FilmTile from '../components/FilmTile';
import Leader from '../components/Leader';
import { getRecommendations, describeError } from '../lib/api';
import { credits, matchPercent, whyItMatched } from '../lib/film';

const SORTS = [
  { id: 'match', label: 'Best match' },
  { id: 'rating', label: 'Highest rated' },
  { id: 'newest', label: 'Newest' },
];

const SORTERS = {
  match: (a, b) => (b.final_score ?? 0) - (a.final_score ?? 0),
  rating: (a, b) => (b.vote_average ?? 0) - (a.vote_average ?? 0),
  newest: (a, b) => (b.release_year ?? 0) - (a.release_year ?? 0),
};

function topGenres(movies, n) {
  const counts = new Map();
  movies.forEach((m) => (m.genres || []).forEach((g) => counts.set(g, (counts.get(g) || 0) + 1)));
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([g]) => g);
}

export default function SearchPage() {
  const [params] = useSearchParams();
  const query = params.get('q') || '';
  const [state, setState] = useState({ loading: false, error: null, matches: [], recs: [] });
  const [sort, setSort] = useState('match');
  const [genre, setGenre] = useState(null);
  const [open, setOpen] = useState(null);
  const requestId = useRef(0);

  const run = () => {
    if (!query) return;
    const id = ++requestId.current;
    setState({ loading: true, error: null, matches: [], recs: [] });
    setSort('match');
    setGenre(null);
    getRecommendations(query)
      .then((d) => {
        if (id !== requestId.current) return;
        setState({ loading: false, error: null, matches: d.matches || [], recs: d.recommendations || [] });
      })
      .catch((err) => {
        if (id !== requestId.current) return;
        setState({ loading: false, error: describeError(err), matches: [], recs: [] });
      });
  };

  useEffect(() => {
    run();
    document.title = query ? `${query} · Cinephilia` : 'Cinephilia';
  }, [query]); // eslint-disable-line react-hooks/exhaustive-deps

  const { recs, loading, error } = state;
  // The backend's fuzzy title search is generous ("Conception" for "Inception");
  // keep the titles that genuinely contain the query when there are any.
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const strong = state.matches.filter((m) => m.title.toLowerCase().includes(q));
    return strong.length ? strong : state.matches.slice(0, 6);
  }, [state.matches, query]);
  const genres = useMemo(() => topGenres(recs, 4), [recs]);
  const filtered = useMemo(() => {
    const list = genre ? recs.filter((m) => (m.genres || []).includes(genre)) : recs;
    return [...list].sort(SORTERS[sort]);
  }, [recs, sort, genre]);

  const features = sort === 'match' && !genre ? filtered.slice(0, 3) : [];
  const rest = features.length ? filtered.slice(3) : filtered;
  const reasonFor = (m) => whyItMatched(m, matches);

  return (
    <main id="main" className="results">
      <header className="results__head">
        <h1 className="results__title">
          <span className="results__for">A programme for</span>
          <q>{query}</q>
        </h1>
        {!loading && !error && recs.length > 0 && (
          <p className="results__summary">
            {matches.length > 0
              ? `Built around ${matches.length === 1 ? matches[0].title : `${matches.length} titles that match your words`}.`
              : 'Chosen from films whose stories sound like your description.'}
          </p>
        )}
      </header>

      {loading && (
        <Leader size="lg" label="Threading the projector…" detail="Finding films that fit. This usually takes a few seconds." />
      )}

      {!loading && error && (
        <section className="state">
          <h2 className="state__title">We couldn&rsquo;t put this programme together</h2>
          <p className="state__text">{error}</p>
          <button type="button" className="btn btn--primary" onClick={run}>Try again</button>
        </section>
      )}

      {!loading && !error && query && recs.length === 0 && matches.length === 0 && (
        <section className="state">
          <h2 className="state__title">Nothing on the programme for that yet</h2>
          <p className="state__text">
            Try a film title, a director or actor, or describe the story in a few more words,
            like &ldquo;a quiet road movie through the desert&rdquo;.
          </p>
          <Link to="/" className="btn btn--ghost">Back to the programme</Link>
        </section>
      )}

      {!loading && recs.length > 0 && (
        <>
          <div className="controls" role="group" aria-label="Sort and filter">
            <div className="segmented" role="radiogroup" aria-label="Sort by">
              {SORTS.map((s) => (
                <button key={s.id} type="button" role="radio" aria-checked={sort === s.id}
                  className="segmented__option" onClick={() => setSort(s.id)}>{s.label}</button>
              ))}
            </div>
            {genres.length > 1 && (
              <div className="filters" aria-label="Filter by genre">
                {genres.map((g) => (
                  <button key={g} type="button" className="chip" aria-pressed={genre === g}
                    onClick={() => setGenre(genre === g ? null : g)}>{g}</button>
                ))}
              </div>
            )}
          </div>

          {features.length > 0 && (
            <section className="features" aria-label="Tonight's features">
              {features.map((m, i) => (
                <article key={m.id ?? i} className={`slip${i === 0 ? ' slip--lead' : ''}`}>
                  <button type="button" className="slip__poster" onClick={() => setOpen(m)} aria-label={`Open the note for ${m.title}`}>
                    <Poster movie={m} eager />
                  </button>
                  <div className="slip__text">
                    <h3 className="slip__title">
                      <button type="button" onClick={() => setOpen(m)}>{m.title}</button>
                    </h3>
                    <p className="slip__credits">
                      <span className="slip__order">{i === 0 ? 'The feature' : i === 1 ? 'Second feature' : 'Late show'}</span>
                      {credits(m)}
                    </p>
                    <p className="slip__reason">{reasonFor(m)}</p>
                    {i === 0 && m.overview && <p className="slip__overview">{m.overview}</p>}
                    <div className="slip__foot">
                      {matchPercent(m) != null && <span className="slip__match">{matchPercent(m)}% match</span>}
                      <SaveButton movie={m} />
                    </div>
                  </div>
                </article>
              ))}
            </section>
          )}

          {rest.length > 0 ? (
            <section className="listing" aria-labelledby="listing-title">
              <h2 id="listing-title" className="section-title">
                {features.length ? 'Also in the season' : `${filtered.length} films`}
              </h2>
              <ol className="listing__rows">
                {rest.map((m, i) => (
                  <li key={m.id ?? i} className="row">
                    <button type="button" className="row__open" onClick={() => setOpen(m)}>
                      <Poster movie={m} className="row__poster" />
                      <span className="row__main">
                        <span className="row__title">{m.title}</span>
                        <span className="row__credits">{credits(m)}</span>
                        <span className="row__reason">{reasonFor(m)}</span>
                      </span>
                      <span className="row__genres">{(m.genres || []).slice(0, 2).join(', ')}</span>
                      <span className="row__score">
                        {m.vote_average > 0 && <span title="TMDB rating">{m.vote_average.toFixed(1)}</span>}
                        {matchPercent(m) != null && <span className="row__match">{matchPercent(m)}%</span>}
                      </span>
                    </button>
                    <SaveButton movie={m} />
                  </li>
                ))}
              </ol>
            </section>
          ) : genre && (
            <p className="state__text">No {genre.toLowerCase()} films in this programme. <button type="button" className="link" onClick={() => setGenre(null)}>Show all</button></p>
          )}
        </>
      )}

      {!loading && matches.length > 0 && (
        <section className="matched" aria-labelledby="matched-title">
          <h2 id="matched-title" className="section-title">Titles matching your search</h2>
          <div className="matched__track">
            {matches.map((m, i) => <FilmTile key={m.id ?? i} movie={m} onOpen={setOpen} eager={i < 4} />)}
          </div>
        </section>
      )}

      {open && <FilmNote movie={open} reason={recs.includes(open) ? reasonFor(open) : null} onClose={() => setOpen(null)} />}
    </main>
  );
}
