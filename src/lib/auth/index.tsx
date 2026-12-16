'use client';

import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { User, Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase/client';
import { getSafeRedirectPath, type OAuthProvider } from './providers';

export type { OAuthProvider } from './providers';

interface AuthContextType {
  user: User | null;
  session: Session | null;
  loading: boolean;
  signUp: (email: string, password: string, username: string) => Promise<{ error: Error | null; needsEmailConfirmation: boolean }>;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signInWithOAuth: (provider: OAuthProvider) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<{ error: Error | null }>;
  updatePassword: (password: string) => Promise<{ error: Error | null }>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(Boolean(supabase));

  useEffect(() => {
    if (!supabase) return;
    const authClient = supabase;

    let active = true;
    void authClient.auth.getSession().then(({ data: { session }, error }) => {
      if (!active) return;
      if (error) console.error('Unable to restore auth session:', error.message);
      const verifiedSession = session?.user.email_confirmed_at ? session : null;
      setSession(verifiedSession);
      setUser(verifiedSession?.user ?? null);
      setLoading(false);
      if (session && !verifiedSession) {
        void authClient.auth.signOut().then(({ error: signOutError }) => {
          if (signOutError) console.error('Unable to clear an unverified restored session:', signOutError.message);
        }).catch((signOutError: unknown) => {
          console.error('Unable to clear an unverified restored session:', signOutError);
        });
      }
    }).catch((error: unknown) => {
      if (!active) return;
      console.error('Unable to restore auth session:', error);
      setLoading(false);
    });

    const { data: { subscription } } = authClient.auth.onAuthStateChange((_event, session) => {
      const verifiedSession = session?.user.email_confirmed_at ? session : null;
      setSession(verifiedSession);
      setUser(verifiedSession?.user ?? null);
      setLoading(false);
      if (session && !verifiedSession) {
        void authClient.auth.signOut().then(({ error: signOutError }) => {
          if (signOutError) console.error('Unable to clear an unverified auth event session:', signOutError.message);
        }).catch((signOutError: unknown) => {
          console.error('Unable to clear an unverified auth event session:', signOutError);
        });
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const signUp = async (email: string, password: string, username: string) => {
    if (!supabase) {
      return {
        error: new Error('Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.'),
        needsEmailConfirmation: false,
      };
    }

    try {
      const normalizedUsername = username.trim().toLowerCase();
      if (!/^[a-z0-9_]{3,20}$/.test(normalizedUsername)) {
        return {
          error: new Error('Username must be 3–20 letters, numbers, or underscores.'),
          needsEmailConfirmation: false,
        };
      }

      const { data: existingProfile, error: usernameLookupError } = await supabase
        .from('profiles')
        .select('id')
        .ilike('username', normalizedUsername)
        .limit(1)
        .maybeSingle();

      if (usernameLookupError) {
        console.error('Unable to verify signup username:', usernameLookupError.message);
        return {
          error: new Error('Unable to verify username availability. Please try again.'),
          needsEmailConfirmation: false,
        };
      }
      if (existingProfile) {
        return {
          error: new Error('That username is already taken. Please choose another.'),
          needsEmailConfirmation: false,
        };
      }

      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { data: { username: normalizedUsername } },
      });
      if (error) {
        const duplicateUsername = error.code === '23505'
          || /duplicate key|username.*already|unique.*username/i.test(error.message);
        return {
          error: new Error(duplicateUsername
            ? 'That username was just claimed. Please choose another.'
            : error.message),
          needsEmailConfirmation: false,
        };
      }

      const needsEmailConfirmation = !data.session || !data.user?.email_confirmed_at;
      if (data.session && !data.user?.email_confirmed_at) {
        const { error: signOutError } = await supabase.auth.signOut();
        if (signOutError) {
          console.error('Unable to clear an unverified signup session:', signOutError.message);
          return {
            error: new Error('Your email is not verified and the temporary session could not be cleared. Please contact support.'),
            needsEmailConfirmation: false,
          };
        }
      }
      return {
        error: null,
        needsEmailConfirmation,
      };
    } catch (error) {
      return {
        error: error instanceof Error ? error : new Error('Unable to create account.'),
        needsEmailConfirmation: false,
      };
    }
  };

  const signIn = async (email: string, password: string) => {
    if (!supabase) {
      return { error: new Error('Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.') };
    }

    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) return { error: new Error(error.message) };
      if (!data.user?.email_confirmed_at) {
        const { error: signOutError } = await supabase.auth.signOut();
        if (signOutError) {
          console.error('Unable to clear an unverified login session:', signOutError.message);
          return { error: new Error('Your email is not verified. The session could not be cleared; contact support.') };
        }
        return { error: new Error('Please verify your email before signing in.') };
      }
      return { error: null };
    } catch (error) {
      return { error: error instanceof Error ? error : new Error('Unable to sign in.') };
    }
  };

  const signInWithOAuth = async (provider: OAuthProvider) => {
    if (!supabase) {
      return { error: new Error('Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.') };
    }
    try {
      const currentUrl = new URL(window.location.href);
      const flow = currentUrl.pathname === '/auth/signup' ? 'signup' : 'login';
      const fallback = flow === 'signup' ? '/play' : '/';
      const destination = getSafeRedirectPath(currentUrl.searchParams.get('redirectTo'), currentUrl.origin, fallback);
      const callbackUrl = new URL('/auth/callback', currentUrl.origin);
      callbackUrl.searchParams.set('redirectTo', destination);
      callbackUrl.searchParams.set('flow', flow);
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo: callbackUrl.toString() },
      });
      return { error: error ? new Error(error.message) : null };
    } catch (error) {
      return { error: error instanceof Error ? error : new Error(`Unable to continue with ${provider}.`) };
    }
  };

  const signOut = async () => {
    if (!supabase) {
      throw new Error('Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.');
    }

    const { error } = await supabase.auth.signOut();
    if (error) throw new Error(error.message);
    setUser(null);
    setSession(null);
  };

  const resetPassword = async (email: string) => {
    if (!supabase) {
      return { error: new Error('Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.') };
    }

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/auth/update-password`,
      });
      return { error: error ? new Error(error.message) : null };
    } catch (error) {
      return { error: error instanceof Error ? error : new Error('Unable to send password reset email.') };
    }
  };

  const updatePassword = async (password: string) => {
    if (!supabase) {
      return { error: new Error('Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.') };
    }

    try {
      const { error } = await supabase.auth.updateUser({ password });
      return { error: error ? new Error(error.message) : null };
    } catch (error) {
      return { error: error instanceof Error ? error : new Error('Unable to update password.') };
    }
  };

  return (
    <AuthContext.Provider value={{ user, session, loading, signUp, signIn, signInWithOAuth, signOut, resetPassword, updatePassword }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}