import { useState } from 'react';
import { placeholderTone } from '../lib/film';

/** Poster image, or a typeset placeholder slip when TMDB has no artwork. */
export default function Poster({ movie, className = '', eager = false }) {
  const [failed, setFailed] = useState(false);
  const show = movie.poster_url && !failed;

  return (
    <div className={`poster ${className}`} style={show ? undefined : { background: placeholderTone(movie.title) }}>
      {show ? (
        <img
          src={movie.poster_url}
          alt=""
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          onError={() => setFailed(true)}
        />
      ) : (
        <span className="poster__placeholder" aria-hidden="true">
          <span className="poster__placeholder-title">{movie.title}</span>
          {movie.release_year && <span className="poster__placeholder-year">{movie.release_year}</span>}
        </span>
      )}
    </div>
  );
}
