import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useWatchlist } from '../context/WatchlistContext';
import FilmTile from '../components/FilmTile';
import FilmNote from '../components/FilmNote';

function decadeOf(year) {
  return year ? `${Math.floor(year / 10) * 10}s` : 'Undated';
}

export default function WatchlistPage() {
  const { watchlist } = useWatchlist();
  const [open, setOpen] = useState(null);

  // Group by decade, newest first, like a season sorted into retrospectives.
  const groups = useMemo(() => {
    const map = new Map();
    [...watchlist]
      .sort((a, b) => (b.release_year ?? 0) - (a.release_year ?? 0))
      .forEach((m) => {
        const d = decadeOf(m.release_year);
        if (!map.has(d)) map.set(d, []);
        map.get(d).push(m);
      });
    return [...map.entries()];
  }, [watchlist]);

  return (
    <main id="main" className="season">
      <header className="season__head">
        <h1 className="season__title">Your season</h1>
        <p className="season__summary">
          {watchlist.length === 0
            ? 'Films you save will be gathered here, sorted by decade.'
            : `${watchlist.length} film${watchlist.length === 1 ? '' : 's'} on your programme, across ${groups.length} ${groups.length === 1 ? 'decade' : 'decades'}.`}
        </p>
      </header>

      {watchlist.length === 0 ? (
        <section className="state">
          <h2 className="state__title">Nothing programmed yet</h2>
          <p className="state__text">Open any film and choose &ldquo;Add to your season&rdquo;, or tap the bookmark on its poster.</p>
          <Link to="/" className="btn btn--primary">Find something to watch</Link>
        </section>
      ) : (
        groups.map(([decade, movies]) => (
          <section key={decade} className="decade" aria-labelledby={`decade-${decade}`}>
            <h2 id={`decade-${decade}`} className="decade__title">
              {decade}<span className="decade__count">{movies.length}</span>
            </h2>
            <div className="grid">
              {movies.map((m, i) => <FilmTile key={m.id ?? `${m.title}-${i}`} movie={m} onOpen={setOpen} />)}
            </div>
          </section>
        ))
      )}

      {open && <FilmNote movie={open} onClose={() => setOpen(null)} />}
    </main>
  );
}
