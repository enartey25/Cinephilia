import { useWatchlist } from '../context/WatchlistContext';

/** Add/remove a film from the visitor's season. Always visible; never nested inside another control. */
export default function SaveButton({ movie, variant = 'icon' }) {
  const { toggleWatchlist, isInWatchlist } = useWatchlist();
  const saved = isInWatchlist(movie);
  const label = saved ? `Remove ${movie.title} from your season` : `Add ${movie.title} to your season`;

  if (variant === 'full') {
    return (
      <button type="button" className={`btn ${saved ? 'btn--ghost' : 'btn--primary'}`}
        onClick={() => toggleWatchlist(movie)} aria-pressed={saved}>
        {saved ? 'In your season' : 'Add to your season'}
      </button>
    );
  }

  return (
    <button type="button" className={`save${saved ? ' save--on' : ''}`}
      onClick={() => toggleWatchlist(movie)} aria-pressed={saved} aria-label={label} title={label}>
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <path d="M6 3.5h12v17l-6-4.2-6 4.2z" fill={saved ? 'currentColor' : 'none'}
          stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
      </svg>
    </button>
  );
}
