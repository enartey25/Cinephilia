import { useEffect } from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import Navbar from './components/Navbar';
import { WarmupBanner, Toast } from './components/Notices';
import Home from './pages/Home';
import SearchPage from './pages/SearchPage';
import WatchlistPage from './pages/WatchlistPage';
import BrowsePage from './pages/BrowsePage';
import AccountPage from './pages/AccountPage';
import WelcomePage from './pages/WelcomePage';
import LegalPage from './pages/LegalPage';
import StorageNotice from './components/StorageNotice';
import { Link } from 'react-router-dom';

export default function App() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
    if (pathname === '/') document.title = 'Cinephilia · Find tonight’s film';
    if (pathname === '/watchlist') document.title = 'Your season · Cinephilia';
    if (pathname === '/browse') document.title = 'The reel · Cinephilia';
    if (pathname === '/account') document.title = 'Account · Cinephilia';
    if (pathname === '/welcome') document.title = 'Your tastes · Cinephilia';
    if (pathname === '/privacy') document.title = 'Privacy policy · Cinephilia';
    if (pathname === '/terms') document.title = 'Terms of service · Cinephilia';
    if (pathname === '/cookies') document.title = 'Cookie and storage policy · Cinephilia';
  }, [pathname]);

  return (
    <div className="app">
      <Navbar />
      <WarmupBanner />
      <div className="route" key={pathname}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/search" element={<SearchPage />} />
        <Route path="/watchlist" element={<WatchlistPage />} />
        <Route path="/browse" element={<BrowsePage />} />
        <Route path="/account" element={<AccountPage />} />
        <Route path="/welcome" element={<WelcomePage />} />
        <Route path="/privacy" element={<LegalPage doc="privacy" />} />
        <Route path="/terms" element={<LegalPage doc="terms" />} />
        <Route path="/cookies" element={<LegalPage doc="cookies" />} />
      </Routes>
      </div>
      <footer className="colophon">
        <nav className="colophon__links" aria-label="Legal">
          <Link to="/privacy">Privacy</Link>
          <Link to="/terms">Terms</Link>
          <Link to="/cookies">Cookies &amp; storage</Link>
        </nav>
        <p>Cinephilia. Film data and posters from TMDB; this product uses the TMDB API but is not endorsed or certified by TMDB.</p>
      </footer>
      <Toast />
      <StorageNotice />
    </div>
  );
}
