import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { getWatchlist, addToWatchlist, removeFromWatchlist } from '../lib/api';
import { useAuth } from './AuthContext';

// ---------------------------------------------------------------------------
// Anonymous device identity
// Each visitor gets a stable UUID stored in localStorage.
// This is used as the row key in Supabase — no login required.
// ---------------------------------------------------------------------------

const STORAGE_KEY = 'cinephilia_watchlist';
const USER_ID_KEY = 'cinephilia_user_id';

function readStorage(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function writeStorage(key, value) {
  try { localStorage.setItem(key, value); } catch { /* storage unavailable */ }
}

// One-time migration from the old WatchTower keys so users keep their lists.
try {
  for (const [oldKey, newKey] of [
    ['watchtower_watchlist', STORAGE_KEY],
    ['watchtower_user_id', USER_ID_KEY],
  ]) {
    const old = localStorage.getItem(oldKey);
    if (old !== null && localStorage.getItem(newKey) === null) {
      localStorage.setItem(newKey, old);
    }
    localStorage.removeItem(oldKey);
  }
} catch { /* storage unavailable */ }

function getOrCreateUserId() {
  let id = readStorage(USER_ID_KEY);
  if (!id) {
    id = crypto.randomUUID();
    writeStorage(USER_ID_KEY, id);
  }
  return id;
}

const USER_ID = getOrCreateUserId();

function readLocal() {
  try { return JSON.parse(readStorage(STORAGE_KEY) || "[]"); } catch { return []; }
}

/** Same film? Prefer TMDB ids; fall back to title for entries saved before ids existed. */
export function sameFilm(a, b) {
  if (a?.id != null && b?.id != null) return a.id === b.id;
  return a?.title === b?.title;
}

// ---------------------------------------------------------------------------
// Context
// ---------------------------------------------------------------------------

const WatchlistContext = createContext(null);

export function WatchlistProvider({ children }) {
  const [watchlist, setWatchlist] = useState(() => {
    try {
      return JSON.parse(readStorage(STORAGE_KEY) || '[]');
    } catch {
      return [];
    }
  });
  const [supabaseReady, setSupabaseReady] = useState(false);
  const [notice, setNotice] = useState(null); // { text, undo? }
  const noticeTimer = useRef(null);

  const { user, ready } = useAuth();
  const accountId = user?.id ?? null;
  const previousAccount = useRef(undefined);

  // Load the list for whoever is here: the account when signed in, else this device.
  // On first sign-in, anything saved as a guest is carried into the account.
  useEffect(() => {
    if (!ready) return undefined;
    let cancelled = false;
    const wasSignedIn = previousAccount.current;
    previousAccount.current = accountId;

    if (wasSignedIn && !accountId) {          // signed out: don't leave their list on a shared device
      setWatchlist([]);
      writeStorage(STORAGE_KEY, '[]');
    }
    const guestItems = accountId && !wasSignedIn ? readLocal() : [];

    getWatchlist(USER_ID)
      .then(async (data) => {
        if (cancelled || !data.supabase_enabled) return;
        let movies = (data.watchlist || []).map((row) => ({
          ...row.movie,
          savedAt: new Date(row.saved_at).getTime(),
        }));
        const missing = guestItems.filter((g) => !movies.some((m) => sameFilm(m, g)));
        if (missing.length) {
          await Promise.allSettled(missing.map((m) => addToWatchlist(USER_ID, m)));
          movies = [...missing, ...movies];
        }
        if (cancelled) return;
        setWatchlist(movies);
        writeStorage(STORAGE_KEY, JSON.stringify(movies));
        setSupabaseReady(true);
      })
      .catch(() => { /* offline or not configured: keep the local copy */ });
    return () => { cancelled = true; };
  }, [accountId, ready]);

  const showNotice = useCallback((next) => {
    clearTimeout(noticeTimer.current);
    setNotice(next);
    noticeTimer.current = setTimeout(() => setNotice(null), 6000);
  }, []);

  const persist = useCallback((updated) => {
    writeStorage(STORAGE_KEY, JSON.stringify(updated));
    return updated;
  }, []);

  const add = useCallback((movie, { quiet = false } = {}) => {
    setWatchlist((prev) => persist([{ ...movie, savedAt: movie.savedAt ?? Date.now() },
      ...prev.filter((m) => !sameFilm(m, movie))]));
    if (supabaseReady) addToWatchlist(USER_ID, movie).catch(console.warn);
    if (!quiet) showNotice({ text: `${movie.title} added to your season` });
  }, [persist, showNotice, supabaseReady]);

  const remove = useCallback((movie) => {
    setWatchlist((prev) => persist(prev.filter((m) => !sameFilm(m, movie))));
    if (supabaseReady) removeFromWatchlist(USER_ID, movie.title).catch(console.warn);
    showNotice({ text: `${movie.title} removed`, undo: () => { add(movie, { quiet: true }); setNotice(null); } });
  }, [add, persist, showNotice, supabaseReady]);

  const isInWatchlist = useCallback(
    (movie) => watchlist.some((m) => sameFilm(m, movie)),
    [watchlist],
  );

  const toggleWatchlist = useCallback(
    (movie) => (isInWatchlist(movie) ? remove(movie) : add(movie)),
    [add, remove, isInWatchlist],
  );

  return (
    <WatchlistContext.Provider value={{
      watchlist, toggleWatchlist, isInWatchlist, remove, notice,
      dismissNotice: () => setNotice(null), userId: USER_ID,
    }}>
      {children}
    </WatchlistContext.Provider>
  );
}

export function useWatchlist() {
  const ctx = useContext(WatchlistContext);
  if (!ctx) throw new Error('useWatchlist must be used within WatchlistProvider');
  return ctx;
}
