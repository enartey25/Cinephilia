import { useCallback, useEffect, useRef, useState } from 'react';
import Poster from '../components/Poster';
import SaveButton from '../components/SaveButton';
import FilmNote from '../components/FilmNote';
import Leader from '../components/Leader';
import { getBrowse, describeError } from '../lib/api';
import { credits } from '../lib/film';
import { useReveal } from '../lib/useReveal';

// A fresh shuffle per visit, kept for the session so a reload resumes the same reel.
function sessionSeed() {
  try {
    let s = sessionStorage.getItem('cinephilia_reel_seed');
    if (!s) { s = Math.random().toString(36).slice(2, 10); sessionStorage.setItem('cinephilia_reel_seed', s); }
    return s;
  } catch {
    return Math.random().toString(36).slice(2, 10);
  }
}

function ReelItem({ movie, side, onOpen, index }) {
  const ref = useReveal();
  return (
    <article ref={ref} className={`reel__item reel__item--${side}`} aria-posinset={index + 1}>
      <button type="button" className="reel__poster" onClick={() => onOpen(movie)} aria-label={`Open the note for ${movie.title}`}>
        <Poster movie={movie} />
      </button>
      <div className="reel__text">
        <h2 className="reel__title">
          <button type="button" onClick={() => onOpen(movie)}>{movie.title}</button>
        </h2>
        <p className="reel__credits">{credits(movie)}</p>
        {movie.genres?.length > 0 && <p className="reel__genres">{movie.genres.slice(0, 3).join(' · ')}</p>}
        {movie.tagline && <p className="reel__tagline">{movie.tagline}</p>}
        {movie.overview && <p className="reel__overview">{movie.overview}</p>}
        <div className="reel__foot">
          {movie.vote_average > 0 && (
            <span className="reel__rating"><strong>{movie.vote_average.toFixed(1)}</strong>/10</span>
          )}
          <SaveButton movie={movie} variant="full" />
        </div>
      </div>
    </article>
  );
}

export default function BrowsePage() {
  const [seed] = useState(sessionSeed);
  const [films, setFilms] = useState([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [open, setOpen] = useState(null);
  const sentinel = useRef(null);
  const busy = useRef(false);

  const loadMore = useCallback(() => {
    if (busy.current || !hasMore) return;
    busy.current = true;
    setLoading(true);
    setError(null);
    getBrowse(page, seed)
      .then((d) => {
        setFilms((prev) => {
          const seen = new Set(prev.map((m) => m.id));
          return [...prev, ...(d.results || []).filter((m) => !seen.has(m.id))];
        });
        setHasMore(Boolean(d.has_more));
        setPage((p) => p + 1);
      })
      .catch((err) => setError(describeError(err)))
      .finally(() => { busy.current = false; setLoading(false); });
  }, [page, seed, hasMore]);

  // Load the next reel whenever the sentinel comes within a screen of view.
  useEffect(() => {
    const el = sentinel.current;
    if (!el || error) return undefined;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) loadMore(); }, { rootMargin: '900px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [loadMore, error]);

  return (
    <main id="main" className="reel">
      <header className="reel__head">
        <h1 className="reel__heading">Keep scrolling. The reel doesn&rsquo;t end.</h1>
        <p className="reel__lede">
          A shuffled walk through well-loved films, one after another. Open any of them for the full note,
          or save the ones that catch your eye.
        </p>
      </header>

      <div className="reel__list" role="feed" aria-busy={loading} aria-label="Film reel">
        {films.map((m, i) => (
          <ReelItem key={m.id} movie={m} index={i} side={i % 2 === 0 ? 'left' : 'right'} onOpen={setOpen} />
        ))}
      </div>

      <div ref={sentinel} className="reel__sentinel" aria-hidden="true" />

      {loading && films.length === 0 && <Leader label="Loading the reel…" />}
      {loading && films.length > 0 && <p className="reel__more" role="status">Threading the next reel…</p>}

      {error && (
        <section className="state">
          <h2 className="state__title">The reel snapped</h2>
          <p className="state__text">{error}</p>
          <button type="button" className="btn btn--primary" onClick={loadMore}>Try again</button>
        </section>
      )}

      {!hasMore && films.length > 0 && (
        <p className="reel__end">That&rsquo;s the whole reel, {films.length} films. Search for something specific, or reload for a new shuffle.</p>
      )}

      {open && <FilmNote movie={open} onClose={() => setOpen(null)} />}
    </main>
  );
}
