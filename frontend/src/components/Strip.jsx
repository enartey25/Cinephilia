import { useRef } from 'react';
import FilmTile from './FilmTile';
import { useReveal } from '../lib/useReveal';

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');

/** A horizontally scrolling programme strip with a heading and paging buttons. */
export default function Strip({ title, note, movies, loading, onOpen }) {
  const track = useRef(null);
  const reveal = useReveal({ threshold: 0.12 });
  const page = (dir) => {
    const el = track.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.85, behavior: 'smooth' });
  };

  if (!loading && (!movies || movies.length === 0)) return null;

  return (
    <section ref={reveal} className="strip" aria-labelledby={`strip-${slug(title)}`}>
      <header className="strip__head">
        <div>
          <h2 id={`strip-${slug(title)}`} className="strip__title">{title}</h2>
          {note && <p className="strip__note">{note}</p>}
        </div>
        {!loading && (
          <div className="strip__paging">
            <button type="button" className="pager" onClick={() => page(-1)} aria-label={`Scroll ${title} back`}>
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
            <button type="button" className="pager" onClick={() => page(1)} aria-label={`Scroll ${title} forward`}>
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
          </div>
        )}
      </header>

      <div className="strip__track" ref={track}>
        {loading
          ? Array.from({ length: 7 }, (_, i) => <div key={i} className="tile tile--ghost" aria-hidden="true"><div className="poster" /></div>)
          : movies.map((m, i) => <FilmTile key={m.id ?? `${m.title}-${i}`} movie={m} onOpen={onOpen} eager={i < 4} />)}
      </div>
    </section>
  );
}
