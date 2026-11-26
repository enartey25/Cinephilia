import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { exportMyData, deleteMyAccount, describeError } from '../lib/api';
import { LEGAL } from '../legal/config';
import { useAuth } from '../context/AuthContext';
import { PASSWORD_RULES, passwordOk, authMessage } from '../lib/password';
import Poster from '../components/Poster';

function PasswordField({ id, label, value, onChange, autoComplete, showRules = false }) {
  const [show, setShow] = useState(false);
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="field__row">
        <input id={id} type={show ? 'text' : 'password'} value={value} required
          autoComplete={autoComplete} onChange={(e) => onChange(e.target.value)}
          aria-describedby={showRules ? `${id}-rules` : undefined} />
        <button type="button" className="field__toggle" onClick={() => setShow((s) => !s)}
          aria-pressed={show}>{show ? 'Hide' : 'Show'}</button>
      </div>
      {showRules && (
        <ul id={`${id}-rules`} className="rules" aria-live="polite">
          {PASSWORD_RULES.map((r) => {
            const ok = r.test(value);
            return (
              <li key={r.id} className={ok ? 'rules__ok' : ''}>
                <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                  {ok
                    ? <path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    : <circle cx="8" cy="8" r="5" fill="none" stroke="currentColor" strokeWidth="1.5" />}
                </svg>
                <span>{r.label}</span><span className="visually-hidden">{ok ? ' (done)' : ' (needed)'}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function AuthForms({ initialMode = 'signup' }) {
  const { signIn, signUp, sendReset } = useAuth();
  const [mode, setMode] = useState(initialMode); // signup | signin | reset
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [sent, setSent] = useState(null); // 'confirm' | 'reset'

  const submit = async (e) => {
    e.preventDefault();
    setError(null);
    if (mode === 'signup' && !passwordOk(password)) {
      setError('Your password needs to meet every rule below.');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'signup') {
        const { data, error: err } = await signUp(email.trim(), password);
        if (err) throw err;
        // Supabase returns a user with no identities when the email is already registered.
        if (data.user && data.user.identities?.length === 0) {
          throw new Error('User already registered');
        }
        if (!data.session) setSent('confirm');
      } else if (mode === 'signin') {
        const { error: err } = await signIn(email.trim(), password);
        if (err) throw err;
      } else {
        const { error: err } = await sendReset(email.trim());
        if (err) throw err;
        setSent('reset');
      }
    } catch (err) {
      setError(authMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (sent) {
    return (
      <section className="auth__card" aria-live="polite">
        <h2 className="auth__title">Check your inbox</h2>
        <p className="auth__text">
          {sent === 'confirm'
            ? <>We sent a confirmation link to <strong>{email}</strong>. Open it on this device and we&rsquo;ll take you straight to choosing your tastes.</>
            : <>If there&rsquo;s an account for <strong>{email}</strong>, a link to set a new password is on its way.</>}
        </p>
        <button type="button" className="btn btn--ghost" onClick={() => { setSent(null); setMode('signin'); }}>Back to sign in</button>
      </section>
    );
  }

  return (
    <section className="auth__card">
      {mode !== 'reset' && (
        <div className="segmented auth__switch" role="tablist" aria-label="Account">
          <button type="button" role="tab" aria-selected={mode === 'signup'} className="segmented__option"
            aria-checked={mode === 'signup'} onClick={() => { setMode('signup'); setError(null); }}>Create account</button>
          <button type="button" role="tab" aria-selected={mode === 'signin'} className="segmented__option"
            aria-checked={mode === 'signin'} onClick={() => { setMode('signin'); setError(null); }}>Sign in</button>
        </div>
      )}

      <h2 className="auth__title">
        {mode === 'signup' ? 'Start your season' : mode === 'signin' ? 'Welcome back' : 'Reset your password'}
      </h2>
      <p className="auth__text">
        {mode === 'signup' && 'An email and a password. Then pick a few films you love and we’ll build your feed around them.'}
        {mode === 'signin' && 'Sign in to see your feed, your season and your spins.'}
        {mode === 'reset' && 'Enter your email and we’ll send you a link to choose a new password.'}
      </p>

      <form className="auth__form" onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="email">Email</label>
          <input id="email" type="email" inputMode="email" autoComplete="email" required
            value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        {mode !== 'reset' && (
          <PasswordField id="password" label="Password" value={password} onChange={setPassword}
            autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} showRules={mode === 'signup'} />
        )}
        {error && <p className="auth__error" role="alert">{error}</p>}
        {mode === 'signup' && (
          <p className="auth__fine">
            By creating an account you confirm you&rsquo;re at least {LEGAL.minimumAge} and agree to our{' '}
            <Link to="/terms">terms of service</Link>. Our <Link to="/privacy">privacy policy</Link> explains how we use your email and tastes.
          </p>
        )}
        <button type="submit" className="btn btn--primary auth__submit" disabled={busy || !email}>
          {busy ? 'One moment…' : mode === 'signup' ? 'Create account' : mode === 'signin' ? 'Sign in' : 'Send reset link'}
        </button>
      </form>

      <p className="auth__alt">
        {mode === 'signin' && <button type="button" className="link" onClick={() => { setMode('reset'); setError(null); }}>Forgot your password?</button>}
        {mode === 'reset' && <button type="button" className="link" onClick={() => { setMode('signin'); setError(null); }}>Back to sign in</button>}
      </p>
    </section>
  );
}

function NewPassword() {
  const { setNewPassword } = useAuth();
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (!passwordOk(password)) { setError('Your password needs to meet every rule below.'); return; }
    setBusy(true);
    const { error: err } = await setNewPassword(password);
    setBusy(false);
    if (err) setError(authMessage(err));
  };
  return (
    <section className="auth__card">
      <h2 className="auth__title">Choose a new password</h2>
      <form className="auth__form" onSubmit={submit} noValidate>
        <PasswordField id="new-password" label="New password" value={password} onChange={setPassword}
          autoComplete="new-password" showRules />
        {error && <p className="auth__error" role="alert">{error}</p>}
        <button type="submit" className="btn btn--primary auth__submit" disabled={busy}>{busy ? 'Saving…' : 'Save password'}</button>
      </form>
    </section>
  );
}

function Profile() {
  const { me, profile, signOut } = useAuth();
  return (
    <section className="auth__card auth__card--wide">
      <h2 className="auth__title">Your account</h2>
      <p className="auth__text">Signed in as <strong>{me?.email}</strong>.</p>
      {profile && (
        <>
          <dl className="tastes">
            {profile.genres?.length > 0 && <div><dt>Genres</dt><dd>{profile.genres.join(', ')}</dd></div>}
            {profile.interests?.length > 0 && <div><dt>Interests</dt><dd>{profile.interests.join(', ')}</dd></div>}
          </dl>
          {profile.seeds?.length > 0 && (
            <div className="tastes__films" aria-label="Films your feed is built around">
              {profile.seeds.map((m) => <Poster key={m.id} movie={m} />)}
            </div>
          )}
        </>
      )}
      <div className="auth__actions">
        <Link to="/welcome" className="btn btn--primary">{profile ? 'Change my tastes' : 'Set up my tastes'}</Link>
        <Link to="/browse" className="btn btn--ghost">Go to my feed</Link>
        <button type="button" className="btn btn--quiet" onClick={signOut}>Sign out</button>
      </div>
      <YourData />
    </section>
  );
}

function YourData() {
  const { signOut } = useAuth();
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);

  const download = async () => {
    setBusy('export'); setError(null);
    try {
      const data = await exportMyData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'cinephilia-my-data.json';
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (e) { setError(describeError(e)); }
    setBusy(null);
  };

  const remove = async () => {
    setBusy('delete'); setError(null);
    try {
      await deleteMyAccount();
      await signOut();
    } catch (e) { setError(describeError(e)); setBusy(null); }
  };

  return (
    <section className="yourdata" aria-labelledby="yourdata-title">
      <h3 id="yourdata-title" className="yourdata__title">Your data</h3>
      <p className="auth__text">Download everything we hold about you, or delete your account and all of it for good. <Link to="/privacy">How we use your data</Link>.</p>
      <div className="auth__actions">
        <button type="button" className="btn btn--ghost" onClick={download} disabled={busy !== null}>
          {busy === 'export' ? 'Preparing…' : 'Download my data'}
        </button>
        {!confirming && (
          <button type="button" className="btn btn--danger" onClick={() => setConfirming(true)}>Delete my account</button>
        )}
      </div>
      {confirming && (
        <div className="danger" role="group" aria-labelledby="danger-title">
          <p id="danger-title"><strong>This permanently deletes your account, your tastes and your saved films.</strong> It can&rsquo;t be undone.</p>
          <div className="field">
            <label htmlFor="confirm-delete">Type DELETE to confirm</label>
            <input id="confirm-delete" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
          </div>
          <div className="auth__actions">
            <button type="button" className="btn btn--danger" disabled={typed !== 'DELETE' || busy !== null} onClick={remove}>
              {busy === 'delete' ? 'Deleting…' : 'Permanently delete'}
            </button>
            <button type="button" className="btn btn--quiet" onClick={() => { setConfirming(false); setTyped(''); }}>Keep my account</button>
          </div>
        </div>
      )}
      {error && <p className="auth__error" role="alert">{error}</p>}
    </section>
  );
}

export default function AccountPage() {
  const { enabled, ready, user, recovering, me, onboarded, linkProblem } = useAuth();

  if (!enabled) {
    return (
      <main id="main" className="auth">
        <section className="state">
          <h1 className="state__title">Accounts aren&rsquo;t switched on yet</h1>
          <p className="state__text">You can still search, browse and save films on this device.</p>
        </section>
      </main>
    );
  }
  if (!ready) return <main id="main" className="auth" />;
  if (user && me && !onboarded && !recovering) return <Navigate to="/welcome" replace />;

  return (
    <main id="main" className="auth">
      <header className="auth__head">
        <h1 className="auth__heading">{user ? 'Your account' : 'Your own programme, kept for you'}</h1>
      </header>
      {linkProblem && !user && <p className="auth__note" role="status">{linkProblem}</p>}
      {recovering ? <NewPassword /> : user ? <Profile /> : <AuthForms initialMode={linkProblem ? 'signin' : 'signup'} />}
    </main>
  );
}
