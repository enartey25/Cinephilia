import { useEffect } from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import Navbar from './components/Navbar';
import { WarmupBanner, Toast } from './components/Notices';
import Home from './pages/Home';
import SearchPage from './pages/SearchPage';
import WatchlistPage from './pages/WatchlistPage';

export default function App() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
    if (pathname === '/') document.title = 'Cinephilia · Find tonight’s film';
    if (pathname === '/watchlist') document.title = 'Your season · Cinephilia';
  }, [pathname]);

  return (
    <div className="app">
      <Navbar />
      <WarmupBanner />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/search" element={<SearchPage />} />
        <Route path="/watchlist" element={<WatchlistPage />} />
      </Routes>
      <footer className="colophon">
        <p>Cinephilia. Film data and posters from TMDB; this product is not endorsed or certified by TMDB.</p>
      </footer>
      <Toast />
    </div>
  );
}
