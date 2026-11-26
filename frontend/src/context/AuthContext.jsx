import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { supabase, authEnabled } from '../lib/supabase';
import { getMe } from '../lib/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [ready, setReady] = useState(!authEnabled);
  const [me, setMe] = useState(null);          // { email, profile } from our API
  const [recovering, setRecovering] = useState(false);

  // Explain links that didn't sign anyone in (expired, or opened in a different browser).
  const [linkProblem, setLinkProblem] = useState(null);

  useEffect(() => {
    if (!supabase) return undefined;
    const url = new URL(window.location.href);
    const hash = new URLSearchParams(url.hash.slice(1));
    const linkError = url.searchParams.get('error_description') || hash.get('error_description');
    const hadCode = url.searchParams.has('code');
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
      if (linkError) {
        setLinkProblem(/expired|invalid/i.test(linkError)
          ? 'That link has expired or was already used. Sign in below, or ask for a new one.'
          : linkError);
      } else if (hadCode && !data.session) {
        setLinkProblem('Your email is confirmed. Because the link opened in a different browser or app than the one you signed up in, please sign in below to continue.');
      }
      if (linkError || hadCode) window.history.replaceState(null, '', url.pathname);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      if (event === 'PASSWORD_RECOVERY') setRecovering(true);
      if (event === 'SIGNED_OUT') { setMe(null); setRecovering(false); }
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const refreshMe = useCallback(async () => {
    if (!session) { setMe(null); return null; }
    try {
      const data = await getMe();
      setMe(data);
      return data;
    } catch {
      return null;
    }
  }, [session]);

  useEffect(() => { refreshMe(); }, [refreshMe]);

  const value = useMemo(() => ({
    enabled: authEnabled,
    ready,
    session,
    user: session?.user ?? null,
    me,
    profile: me?.profile ?? null,
    onboarded: Boolean(me?.profile?.onboarded),
    recovering,
    linkProblem,
    clearLinkProblem: () => setLinkProblem(null),
    refreshMe,
    signUp: (email, password) => supabase.auth.signUp({
      email, password, options: { emailRedirectTo: `${window.location.origin}/welcome` },
    }),
    signIn: (email, password) => supabase.auth.signInWithPassword({ email, password }),
    signOut: () => supabase.auth.signOut(),
    sendReset: (email) => supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/account`,
    }),
    setNewPassword: async (password) => {
      const res = await supabase.auth.updateUser({ password });
      if (!res.error) setRecovering(false);
      return res;
    },
  }), [ready, session, me, recovering, linkProblem, refreshMe]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
