import { useEffect, useRef } from 'react';
import { Link, NavLink, useLocation, useSearchParams } from 'react-router-dom';
import { useWatchlist } from '../context/WatchlistContext';
import { useAuth } from '../context/AuthContext';
import SearchForm from './SearchForm';

export default function Navbar() {
  const { watchlist } = useWatchlist();
  const { enabled, user } = useAuth();
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const searchRef = useRef(null);

  // "/" jumps to search from anywhere (unless already typing).
  useEffect(() => {
    const onKey = (e) => {
      const t = e.target;
      const typing = t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
      if (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        (document.getElementById('search-hero') || searchRef.current)?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  return (
    <header className="masthead">
      <a className="skip-link" href="#main">Skip to content</a>
      <div className="masthead__inner">
        <Link to="/" className="wordmark" aria-label="Cinephilia, home">Cinephilia</Link>

        {pathname !== '/' && (
          <div className="masthead__search">
            <SearchForm ref={searchRef} initial={pathname === '/search' ? params.get('q') || '' : ''}
              placeholder="Search by title or mood" />
          </div>
        )}

        <nav className="masthead__nav" aria-label="Main">
          <NavLink to="/" end className="masthead__link">Programme</NavLink>
          <NavLink to="/browse" className="masthead__link">Browse</NavLink>
          <NavLink to="/watchlist" className="masthead__link">
            Your season
            {watchlist.length > 0 && <span className="masthead__count">{watchlist.length}</span>}
          </NavLink>
          {enabled && (
            <NavLink to="/account" className={`masthead__link${user ? '' : ' masthead__link--cta'}`}>
              {user ? 'Account' : 'Sign in'}
            </NavLink>
          )}
        </nav>
      </div>
    </header>
  );
}
