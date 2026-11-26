import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Poster from '../components/Poster';
import SaveButton from '../components/SaveButton';
import FilmNote from '../components/FilmNote';
import Leader from '../components/Leader';
import Randomizer from '../components/Randomizer';
import { useAuth } from '../context/AuthContext';
import { getBrowse, getFeed, describeError } from '../lib/api';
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
    <article ref={ref} className={`reel__item reel__item--${side}`} aria-posinset={index + 1} aria-setsize={-1}>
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

/** Endless, alternating reel fed by `fetchPage(page)` → { results, has_more }. */
function Reel({ fetchPage, label, onOpen }) {
  const [films, setFilms] = useState([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const sentinel = useRef(null);
  const busy = useRef(false);

  const loadMore = useCallback(() => {
    if (busy.current || !hasMore) return;
    busy.current = true;
    setLoading(true);
    setError(null);
    fetchPage(page)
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
  }, [page, hasMore, fetchPage]);

  useEffect(() => {
    const el = sentinel.current;
    if (!el || error) return undefined;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) loadMore(); }, { rootMargin: '900px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [loadMore, error]);

  return (
    <>
      <div className="reel__list" role="feed" aria-busy={loading} aria-label={label}>
        {films.map((m, i) => (
          <ReelItem key={m.id} movie={m} index={i} side={i % 2 === 0 ? 'left' : 'right'} onOpen={onOpen} />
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
        <p className="reel__end">That&rsquo;s the whole reel, {films.length} films. Reload for a new shuffle, or search for something specific.</p>
      )}
    </>
  );
}

function ForYouGate() {
  const { user } = useAuth();
  return (
    <section className="gate">
      <h2 className="gate__title">{user ? 'Tell us what you love first' : 'A reel built around your taste'}</h2>
      <p className="gate__text">
        {user
          ? 'Pick your genres, the stories that pull you in, and five films you love. Your feed starts from there.'
          : 'Create a free account, pick five films you love, and this reel becomes yours: endless, and tuned to you. The wildcard reel stays open to everyone.'}
      </p>
      <Link to={user ? '/welcome' : '/account'} className="btn btn--primary">{user ? 'Set up my tastes' : 'Create a free account'}</Link>
    </section>
  );
}

export default function BrowsePage() {
  const { user, onboarded, ready } = useAuth();
  const [params, setParams] = useSearchParams();
  const [seed] = useState(sessionSeed);
  const [open, setOpen] = useState(null);

  const tab = params.get('tab') || (onboarded ? 'foryou' : 'wildcard');
  const setTab = (t) => setParams({ tab: t }, { replace: true });

  const wildcard = useCallback((page) => getBrowse(page, seed), [seed]);
  const forYou = useCallback((page) => getFeed(page), []);

  return (
    <main id="main" className="reel">
      <header className="reel__head">
        <h1 className="reel__heading">Keep scrolling. The reel doesn&rsquo;t end.</h1>
        <p className="reel__lede">
          Your own reel follows your tastes. The wildcard reel is a shuffled walk through well-loved films of every kind.
        </p>
      </header>

      <Randomizer onOpen={setOpen} />

      <div className="reel__tabs" role="tablist" aria-label="Which reel">
        <button type="button" role="tab" id="tab-foryou" aria-controls="panel-reel" aria-selected={tab === 'foryou'}
          className="reel__tab" onClick={() => setTab('foryou')}>For you</button>
        <button type="button" role="tab" id="tab-wildcard" aria-controls="panel-reel" aria-selected={tab === 'wildcard'}
          className="reel__tab" onClick={() => setTab('wildcard')}>Wildcard</button>
      </div>

      <div id="panel-reel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === 'foryou'
          ? (!ready ? null : user && onboarded
            ? <Reel key={`foryou-${user.id}`} fetchPage={forYou} label="Your reel" onOpen={setOpen} />
            : <ForYouGate />)
          : <Reel key={`wild-${seed}`} fetchPage={wildcard} label="Wildcard reel" onOpen={setOpen} />}
      </div>

      {open && <FilmNote movie={open} onClose={() => setOpen(null)} />}
    </main>
  );
}
