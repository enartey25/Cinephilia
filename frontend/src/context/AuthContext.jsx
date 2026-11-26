import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { supabase, authEnabled } from '../lib/supabase';
import { getMe } from '../lib/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [ready, setReady] = useState(!authEnabled);
  const [me, setMe] = useState(null);          // { email, profile } from our API
  const [recovering, setRecovering] = useState(false);

  useEffect(() => {
    if (!supabase) return undefined;
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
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
  }), [ready, session, me, recovering, refreshMe]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
