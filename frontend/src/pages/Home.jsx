import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import SearchForm from '../components/SearchForm';
import Strip from '../components/Strip';
import FilmNote from '../components/FilmNote';
import { getTrending, getTopRated, describeError } from '../lib/api';

const MOODS = [
  'a slow-burn heist in 1970s Europe',
  'astronauts a long way from home',
  'a family secret at a summer house',
  'a funny, warm film about growing older',
];

function useList(fetcher) {
  const [state, setState] = useState({ movies: [], loading: true, error: null });
  const load = () => {
    setState((s) => ({ ...s, loading: true, error: null }));
    fetcher()
      .then((d) => setState({ movies: d.results || [], loading: false, error: null }))
      .catch((err) => setState({ movies: [], loading: false, error: describeError(err) }));
  };
  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps
  return [state, load];
}

export default function Home() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(null);
  const [nowShowing, reloadNow] = useList(() => getTrending(20));
  const [favourites, reloadFav] = useList(() => getTopRated(20));
  const failed = nowShowing.error && favourites.error;

  return (
    <main id="main" className="home">
      <section className="prompt" aria-labelledby="prompt-title">
        <h1 id="prompt-title" className="prompt__title">What are you in the mood for tonight?</h1>
        <p className="prompt__lede">
          Name a film you love, or describe the one you want: a feeling, a setting, a story.
          We&rsquo;ll programme the evening around it.
        </p>
        <SearchForm size="hero" label="Describe a film or name one you love"
          placeholder="A rainy noir with a twist…" />
        <ul className="prompt__moods" aria-label="Try one of these">
          {MOODS.map((m) => (
            <li key={m}>
              <button type="button" className="mood" onClick={() => navigate(`/search?q=${encodeURIComponent(m)}`)}>
                {m}
              </button>
            </li>
          ))}
        </ul>
      </section>

      {failed ? (
        <section className="state">
          <h2 className="state__title">The programme didn&rsquo;t load</h2>
          <p className="state__text">{nowShowing.error}</p>
          <button type="button" className="btn btn--primary" onClick={() => { reloadNow(); reloadFav(); }}>Try again</button>
        </section>
      ) : (
        <>
          <Strip title="Now showing" note="What audiences are watching this week"
            movies={nowShowing.movies} loading={nowShowing.loading} onOpen={setOpen} />
          <Strip title="Repertory favourites" note="The highest-rated films in the catalogue"
            movies={favourites.movies} loading={favourites.loading} onOpen={setOpen} />
          <section className="onward">
            <h2 className="onward__title">Not sure yet? Just keep scrolling.</h2>
            <p className="onward__text">The reel is an endless, shuffled run of well-loved films, one after another.</p>
            <Link to="/browse" className="btn btn--primary">Browse the reel</Link>
          </section>
        </>
      )}

      {open && <FilmNote movie={open} onClose={() => setOpen(null)} />}
    </main>
  );
}
