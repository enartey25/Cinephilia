import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import Poster from './Poster';
import SaveButton from './SaveButton';
import { credits, matchPercent } from '../lib/film';

/**
 * Programme note for one film. A native <dialog> opened modally gives focus
 * containment, Escape to close and an inert page behind it; focus returns to
 * whatever opened it.
 */
export default function FilmNote({ movie, onClose, reason }) {
  const ref = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement;
    dialog?.showModal();
    document.body.classList.add('no-scroll');
    return () => {
      document.body.classList.remove('no-scroll');
      if (dialog?.open) dialog.close();
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, []);

  const pct = matchPercent(movie);
  const moreLikeThis = () => {
    onClose();
    navigate(`/search?q=${encodeURIComponent(movie.title)}`);
  };

  return (
    <dialog
      ref={ref}
      className="note"
      aria-labelledby="note-title"
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
    >
      <div className="note__sheet">
        <button type="button" className="note__close" onClick={onClose} aria-label="Close">
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </button>

        <Poster movie={movie} className="note__poster" eager />

        <div className="note__body">
          <h2 id="note-title" className="note__title">{movie.title}</h2>
          {credits(movie) && <p className="note__credits">{credits(movie)}</p>}

          <dl className="note__facts">
            {movie.vote_average > 0 && (
              <div><dt>Rating</dt><dd>{movie.vote_average.toFixed(1)}<span>/10</span></dd></div>
            )}
            {pct != null && (
              <div><dt>Match</dt><dd>{pct}<span>%</span></dd></div>
            )}
            {movie.genres?.length > 0 && (
              <div className="note__facts-wide"><dt>Genre</dt><dd className="note__genres">{movie.genres.join(', ')}</dd></div>
            )}
          </dl>

          {reason && <p className="note__reason">{reason}</p>}
          {movie.tagline && <p className="note__tagline">{movie.tagline}</p>}
          {movie.overview && <p className="note__overview">{movie.overview}</p>}
          {movie.cast?.length > 0 && (
            <p className="note__cast"><span>Starring</span> {movie.cast.join(', ')}</p>
          )}

          <div className="note__actions">
            <SaveButton movie={movie} variant="full" />
            <button type="button" className="btn btn--quiet" onClick={moreLikeThis}>More like this</button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
