import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { getRandom, describeError } from '../lib/api';
import { credits } from '../lib/film';
import Poster from './Poster';
import SaveButton from './SaveButton';

/** Pick one film at random: from the visitor's tastes, or from anywhere in the catalogue. */
export default function Randomizer({ onOpen }) {
  const { user, onboarded } = useAuth();
  const [mode, setMode] = useState(onboarded ? 'interests' : 'surprise');
  const [pick, setPick] = useState(null);
  const [spinning, setSpinning] = useState(false);
  const [error, setError] = useState(null);
  const [spins, setSpins] = useState(0);
  const seen = useRef([]);

  const canUseInterests = Boolean(user && onboarded);
  // Profile loads after first paint; default to the visitor's interests once we know they have some.
  useEffect(() => { if (onboarded && !pick) setMode('interests'); }, [onboarded]); // eslint-disable-line react-hooks/exhaustive-deps
  const activeMode = mode === 'interests' && !canUseInterests ? 'surprise' : mode;

  const spin = async () => {
    setSpinning(true);
    setError(null);
    const started = Date.now();
    try {
      const d = await getRandom(activeMode, seen.current);
      // Let the shutter run at least a beat so the reveal feels like a reveal.
      await new Promise((r) => setTimeout(r, Math.max(0, 650 - (Date.now() - started))));
      seen.current = [...seen.current, d.result.id].slice(-40);
      setPick(d.result);
      setSpins((n) => n + 1);
    } catch (e) {
      setError(describeError(e));
    } finally {
      setSpinning(false);
    }
  };

  return (
    <section className="spinner" aria-labelledby="spinner-title">
      <div className="spinner__controls">
        <h2 id="spinner-title" className="spinner__title">Can&rsquo;t decide? Spin for one.</h2>
        <div className="segmented" role="radiogroup" aria-label="Pick from">
          <button type="button" role="radio" aria-checked={activeMode === 'interests'} className="segmented__option"
            disabled={!canUseInterests} onClick={() => setMode('interests')}>My interests</button>
          <button type="button" role="radio" aria-checked={activeMode === 'surprise'} className="segmented__option"
            onClick={() => setMode('surprise')}>Surprise me</button>
        </div>
        {!canUseInterests && (
          <p className="spinner__hint">
            {user ? <><Link to="/welcome">Set up your tastes</Link> to spin from your interests.</>
              : <><Link to="/account">Create a free account</Link> to spin from your interests.</>}
          </p>
        )}
        <button type="button" className="btn btn--primary spinner__go" onClick={spin} disabled={spinning}>
          {spinning ? 'Spinning…' : pick ? 'Spin again' : 'Spin'}
        </button>
        {error && <p className="auth__error" role="alert">{error}</p>}
      </div>

      <div className={`spinner__stage${spinning ? ' is-spinning' : ''}`} aria-live="polite">
        {pick ? (
          <article key={`${pick.id}-${spins}`} className="spun">
            <button type="button" className="spun__poster" onClick={() => onOpen(pick)} aria-label={`Open the note for ${pick.title}`}>
              <Poster movie={pick} eager />
            </button>
            <div className="spun__text">
              <h3 className="spun__title"><button type="button" onClick={() => onOpen(pick)}>{pick.title}</button></h3>
              <p className="spun__credits">{credits(pick)}</p>
              {pick.overview && <p className="spun__overview">{pick.overview}</p>}
              <div className="spun__foot"><SaveButton movie={pick} variant="full" /></div>
            </div>
          </article>
        ) : (
          <p className="spinner__empty">Your film will appear here.</p>
        )}
      </div>
    </section>
  );
}
