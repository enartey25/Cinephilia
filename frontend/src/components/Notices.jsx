import { useEffect, useState } from 'react';
import { warmup } from '../lib/api';
import { useWatchlist } from '../context/WatchlistContext';

/** Banner shown while requests are being retried because the backend is waking up. */
export function WarmupBanner() {
  const [active, setActive] = useState(warmup.active);
  useEffect(() => warmup.subscribe(setActive), []);
  if (!active) return null;
  return (
    <div className="warmup" role="status">
      <span className="warmup__lamp" aria-hidden="true" />
      <p>
        <strong>The projector is warming up.</strong>{' '}
        Our server naps when it&rsquo;s quiet and takes about 30 seconds to wake. Your films will appear on their own.
      </p>
    </div>
  );
}

/** Small confirmation toast for watchlist changes, with undo on removal. */
export function Toast() {
  const { notice, dismissNotice } = useWatchlist();
  if (!notice) return null;
  return (
    <div className="toast" role="status" aria-live="polite">
      <span>{notice.text}</span>
      {notice.undo && (
        <button type="button" className="toast__action" onClick={notice.undo}>Undo</button>
      )}
      <button type="button" className="toast__close" onClick={dismissNotice} aria-label="Dismiss">
        <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
}
