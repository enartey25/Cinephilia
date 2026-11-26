import { useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Poster from '../components/Poster';
import { getOptions, getPickable, searchFilms, saveProfile, describeError } from '../lib/api';
import { credits } from '../lib/film';

const STEPS = ['Genres', 'Interests', 'Five films'];
const NEEDED = 5;

function ChipPicker({ options, chosen, onToggle, max }) {
  return (
    <ul className="picker" role="list">
      {options.map((o) => {
        const on = chosen.includes(o);
        return (
          <li key={o}>
            <button type="button" className="chip chip--lg" aria-pressed={on}
              disabled={!on && chosen.length >= max} onClick={() => onToggle(o)}>{o}</button>
          </li>
        );
      })}
    </ul>
  );
}

export default function WelcomePage() {
  const { enabled, ready, user, profile, refreshMe } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [options, setOptions] = useState({ genres: [], interests: [] });
  const [genres, setGenres] = useState([]);
  const [interests, setInterests] = useState([]);
  const [picked, setPicked] = useState([]);
  const [pool, setPool] = useState([]);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const headingRef = useRef(null);

  useEffect(() => {
    getOptions().then(setOptions).catch((e) => setError(describeError(e)));
    getPickable(36).then((d) => setPool(d.results || [])).catch(() => {});
  }, []);

  // Start from the existing profile when someone comes back to change their tastes.
  useEffect(() => {
    if (!profile) return;
    setGenres(profile.genres || []);
    setInterests(profile.interests || []);
    setPicked(profile.seeds || []);
  }, [profile]);

  useEffect(() => { headingRef.current?.focus(); }, [step]);

  // Debounced title search for the film step.
  useEffect(() => {
    const q = query.trim();
    if (!q) { setResults(null); return undefined; }
    const t = setTimeout(() => {
      searchFilms(q).then((d) => setResults(d.results || [])).catch(() => setResults([]));
    }, 280);
    return () => clearTimeout(t);
  }, [query]);

  if (!enabled) return <Navigate to="/account" replace />;
  if (ready && !user) return <Navigate to="/account" replace />;

  const toggle = (list, setList) => (v) =>
    setList(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const togglePick = (m) => {
    setPicked((p) => (p.some((x) => x.id === m.id) ? p.filter((x) => x.id !== m.id)
      : p.length >= NEEDED ? p : [...p, m]));
  };

  const finish = async () => {
    setSaving(true);
    setError(null);
    try {
      await saveProfile({ genres, interests, seed_ids: picked.map((m) => m.id) });
      await refreshMe();
      navigate('/browse?tab=foryou');
    } catch (e) {
      setError(describeError(e));
      setSaving(false);
    }
  };

  const canNext = step === 0 ? genres.length > 0 : step === 1 ? true : picked.length === NEEDED;
  const films = results ?? pool;

  return (
    <main id="main" className="welcome">
      <ol className="steps" aria-label="Setup progress">
        {STEPS.map((s, i) => (
          <li key={s} className={i === step ? 'steps__now' : i < step ? 'steps__done' : ''}
            aria-current={i === step ? 'step' : undefined}>{s}</li>
        ))}
      </ol>

      {step === 0 && (
        <section className="welcome__step">
          <h1 ref={headingRef} tabIndex={-1} className="welcome__title">Which genres do you reach for?</h1>
          <p className="welcome__text">Choose as many as you like, up to twelve.</p>
          <ChipPicker options={options.genres} chosen={genres} onToggle={toggle(genres, setGenres)} max={12} />
        </section>
      )}

      {step === 1 && (
        <section className="welcome__step">
          <h1 ref={headingRef} tabIndex={-1} className="welcome__title">What kinds of stories pull you in?</h1>
          <p className="welcome__text">Optional, but it sharpens your feed. Up to twelve.</p>
          <ChipPicker options={options.interests} chosen={interests} onToggle={toggle(interests, setInterests)} max={12} />
        </section>
      )}

      {step === 2 && (
        <section className="welcome__step">
          <h1 ref={headingRef} tabIndex={-1} className="welcome__title">Pick five films you love.</h1>
          <p className="welcome__text">Your feed is built around these. Search for any title, or choose from these favourites.</p>

          <div className="tray" aria-live="polite">
            {Array.from({ length: NEEDED }, (_, i) => {
              const m = picked[i];
              return m ? (
                <button key={m.id} type="button" className="tray__slot tray__slot--filled"
                  onClick={() => togglePick(m)} aria-label={`Remove ${m.title}`}>
                  <Poster movie={m} />
                </button>
              ) : <div key={`empty-${i}`} className="tray__slot" aria-hidden="true"><span>{i + 1}</span></div>;
            })}
            <p className="tray__count">{picked.length} of {NEEDED} chosen</p>
          </div>

          <div className="search search--compact welcome__search">
            <label className="visually-hidden" htmlFor="pick-search">Search for a film</label>
            <input id="pick-search" type="search" placeholder="Search for a film you love"
              value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off" />
          </div>

          {results && results.length === 0 && <p className="welcome__text">No films found for &ldquo;{query}&rdquo;. Try another title.</p>}

          <div className="pickgrid">
            {films.map((m) => {
              const on = picked.some((x) => x.id === m.id);
              return (
                <button key={m.id} type="button" className={`pick${on ? ' pick--on' : ''}`} aria-pressed={on}
                  disabled={!on && picked.length >= NEEDED} onClick={() => togglePick(m)}>
                  <Poster movie={m} />
                  <span className="pick__title">{m.title}</span>
                  <span className="pick__credits">{credits(m)}</span>
                  {on && (
                    <span className="pick__check" aria-hidden="true">
                      <svg viewBox="0 0 16 16" width="16" height="16"><path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {error && <p className="auth__error" role="alert">{error}</p>}

      <div className="welcome__nav">
        {step > 0 && <button type="button" className="btn btn--ghost" onClick={() => setStep(step - 1)}>Back</button>}
        {step < STEPS.length - 1 ? (
          <button type="button" className="btn btn--primary" disabled={!canNext} onClick={() => setStep(step + 1)}>
            {step === 1 && interests.length === 0 ? 'Skip' : 'Next'}
          </button>
        ) : (
          <button type="button" className="btn btn--primary" disabled={!canNext || saving} onClick={finish}>
            {saving ? 'Building your feed…' : 'Build my feed'}
          </button>
        )}
      </div>
    </main>
  );
}
