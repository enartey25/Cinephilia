import { useState } from 'react';
import { Link } from 'react-router-dom';

const KEY = 'cinephilia_notice_seen';

function seen() {
  try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
}

/**
 * Cinephilia sets no cookies and uses no tracking; it only keeps strictly necessary items in
 * browser storage. That needs no consent, so this is an information notice with one action.
 * If analytics or other non-essential tools are ever added, replace this with a real
 * accept/reject choice and load those tools only after consent.
 */
export default function StorageNotice() {
  const [hidden, setHidden] = useState(seen);
  if (hidden) return null;
  const close = () => {
    try { localStorage.setItem(KEY, '1'); } catch { /* storage blocked: just hide for now */ }
    setHidden(true);
  };
  return (
    <aside className="notice" aria-label="Cookies and storage">
      <p>
        <strong>No cookies, no tracking.</strong> We only keep what the site needs in your browser, like your
        sign-in and saved films. <Link to="/cookies">Read the cookie and storage policy</Link>.
      </p>
      <button type="button" className="btn btn--primary notice__ok" onClick={close}>Got it</button>
    </aside>
  );
}
