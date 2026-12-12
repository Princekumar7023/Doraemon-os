import type { Session } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import { createContext, use, useCallback, useEffect, useState, type PropsWithChildren } from 'react';
import { AppState } from 'react-native';

import { secureStorage } from './secure-storage';
import { AUTH_STORAGE_KEY, supabase } from './supabase';

type Auth = {
  status: 'loading' | 'signedOut' | 'signedIn';
  session: Session | null;
  signIn(email: string, password: string): Promise<{ error: string | null }>;
  signOut(): Promise<void>;
};

const AuthContext = createContext<Auth | null>(null);

function parseSession(raw: string | null): Session | null {
  try {
    const value = JSON.parse(raw ?? 'null');
    return value?.access_token && value?.refresh_token && value?.expires_at ? value : null;
  } catch {
    return null;
  }
}

function signInMessage(error: { name?: string; code?: string; status?: number }): string {
  if (error.name === 'AuthRetryableFetchError') {
    return 'Cannot reach the server. Check your internet connection.';
  }
  if (error.code === 'invalid_credentials' || error.status === 400) return 'Invalid email or password';
  return 'Sign in failed. Please try again.';
}

export function AuthProvider({ children }: PropsWithChildren) {
  const queryClient = useQueryClient();
  // undefined while the stored session is still being read.
  const [session, setSession] = useState<Session | null | undefined>(undefined);

  const forget = useCallback(() => {
    queryClient.clear();
    setSession(null);
  }, [queryClient]);

  useEffect(() => {
    let decided = false;
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      if (event === 'SIGNED_OUT') {
        decided = true;
        forget();
      } else if (next) {
        decided = true;
        setSession(next);
      }
      // A null INITIAL_SESSION is ignored on purpose: supabase-js also reports it when it is
      // offline and cannot refresh an expired token, although the user is still signed in.
      // A session that is really dead is removed and announced as SIGNED_OUT.
    });

    // Storage decides how the app opens, so starting offline is instant and stays signed in.
    secureStorage.get(AUTH_STORAGE_KEY).then((raw) => {
      if (!decided) setSession(parseSession(raw));
    });

    return () => {
      decided = true;
      data.subscription.unsubscribe();
    };
  }, [forget]);

  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') supabase.auth.startAutoRefresh();
      else supabase.auth.stopAutoRefresh();
    });
    return () => listener.remove();
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      return { error: error ? signInMessage(error) : null };
    } catch {
      return { error: 'Sign in failed. Please try again.' };
    }
  }, []);

  const signOut = useCallback(async () => {
    try {
      // 'local' signs out this phone even when the server cannot be reached.
      await supabase.auth.signOut({ scope: 'local' });
    } catch {
      // The stored session is removed below either way.
    }
    await secureStorage.remove(AUTH_STORAGE_KEY).catch(() => {});
    forget();
  }, [forget]);

  const status = session === undefined ? 'loading' : session ? 'signedIn' : 'signedOut';

  return (
    <AuthContext value={{ status, session: session ?? null, signIn, signOut }}>{children}</AuthContext>
  );
}

export function useAuth(): Auth {
  const auth = use(AuthContext);
  if (!auth) throw new Error('useAuth must be used inside <AuthProvider>');
  return auth;
}
