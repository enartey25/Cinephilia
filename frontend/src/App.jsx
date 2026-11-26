import { useEffect } from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import Navbar from './components/Navbar';
import { WarmupBanner, Toast } from './components/Notices';
import Home from './pages/Home';
import SearchPage from './pages/SearchPage';
import WatchlistPage from './pages/WatchlistPage';
import BrowsePage from './pages/BrowsePage';

export default function App() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
    if (pathname === '/') document.title = 'Cinephilia · Find tonight’s film';
    if (pathname === '/watchlist') document.title = 'Your season · Cinephilia';
    if (pathname === '/browse') document.title = 'The reel · Cinephilia';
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
      </Routes>
      </div>
      <footer className="colophon">
        <p>Cinephilia. Film data and posters from TMDB; this product is not endorsed or certified by TMDB.</p>
      </footer>
      <Toast />
    </div>
  );
}
