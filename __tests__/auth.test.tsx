import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { AuthProvider, useAuth } from '@/lib/auth';
import { getSafeRedirectPath } from '@/lib/auth/providers';
import { supabase } from '@/lib/supabase/client';

jest.mock('@/lib/supabase/client', () => ({
  supabase: {
    auth: {
      getSession: jest.fn(),
      onAuthStateChange: jest.fn(),
      signUp: jest.fn(),
      signInWithPassword: jest.fn(),
      signInWithOAuth: jest.fn(),
      signOut: jest.fn(),
      resetPasswordForEmail: jest.fn(),
      updateUser: jest.fn(),
    },
    from: jest.fn(),
  },
}));

const authClient = supabase as unknown as {
  auth: {
    getSession: jest.Mock;
    onAuthStateChange: jest.Mock;
    signUp: jest.Mock;
    signInWithPassword: jest.Mock;
    signInWithOAuth: jest.Mock;
    signOut: jest.Mock;
    resetPasswordForEmail: jest.Mock;
    updateUser: jest.Mock;
  };
  from: jest.Mock;
};

function AuthActions() {
  const { signUp, signIn, signInWithOAuth, resetPassword } = useAuth();
  const [message, setMessage] = useState('');

  return (
    <div>
      <button onClick={() => void signUp('player@gmail.com', 'password123', 'NewPlayer').then((result) => {
        setMessage(result.error?.message ?? (result.needsEmailConfirmation ? 'verification-required' : 'created'));
      })}>
        Sign up
      </button>
      <button onClick={() => void signIn('player@gmail.com', 'password123').then((result) => {
        setMessage(result.error?.message ?? 'signed-in');
      })}>
        Sign in
      </button>
      <button onClick={() => void signInWithOAuth('github').then((result) => {
        setMessage(result.error?.message ?? 'oauth-started');
      })}>
        Continue with GitHub
      </button>
      <button onClick={() => void signInWithOAuth('google').then((result) => {
        setMessage(result.error?.message ?? 'oauth-started');
      })}>
        Continue with Google
      </button>
      <button onClick={() => void resetPassword('player@gmail.com').then((result) => {
        setMessage(result.error?.message ?? 'reset-sent');
      })}>
        Reset password
      </button>
      <output role="status">{message}</output>
    </div>
  );
}

describe('email and password authentication', () => {
  const maybeSingle = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    window.history.replaceState({}, '', '/');
    maybeSingle.mockResolvedValue({ data: null, error: null });
    const limit = jest.fn(() => ({ maybeSingle }));
    const ilike = jest.fn(() => ({ limit }));
    const select = jest.fn(() => ({ ilike }));
    authClient.from.mockReturnValue({ select });
    authClient.auth.getSession.mockResolvedValue({ data: { session: null }, error: null });
    authClient.auth.onAuthStateChange.mockReturnValue({
      data: { subscription: { unsubscribe: jest.fn() } },
    });
    authClient.auth.signOut.mockResolvedValue({ error: null });
  });

  it('allows personal email addresses and requires email verification before access', async () => {
    authClient.auth.signUp.mockResolvedValue({
      data: { session: null, user: { email_confirmed_at: null } },
      error: null,
    });
    render(<AuthProvider><AuthActions /></AuthProvider>);

    fireEvent.click(screen.getByRole('button', { name: 'Sign up' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('verification-required'));

    expect(authClient.auth.signUp).toHaveBeenCalledWith({
      email: 'player@gmail.com',
      password: 'password123',
      options: { data: { username: 'newplayer' } },
    });
  });

  it('rejects a username already used by an existing profile before creating an auth account', async () => {
    maybeSingle.mockResolvedValue({ data: { id: 'existing-profile' }, error: null });
    render(<AuthProvider><AuthActions /></AuthProvider>);

    fireEvent.click(screen.getByRole('button', { name: 'Sign up' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('already taken'));

    expect(authClient.auth.signUp).not.toHaveBeenCalled();
  });

  it('fails closed when username availability cannot be checked', async () => {
    maybeSingle.mockResolvedValue({ data: null, error: { message: 'permission denied' } });
    render(<AuthProvider><AuthActions /></AuthProvider>);

    fireEvent.click(screen.getByRole('button', { name: 'Sign up' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Unable to verify username availability'));

    expect(authClient.auth.signUp).not.toHaveBeenCalled();
  });

  it('clears and rejects an unverified password-login session', async () => {
    authClient.auth.signInWithPassword.mockResolvedValue({
      data: { user: { email_confirmed_at: null }, session: { access_token: 'test-token' } },
      error: null,
    });
    render(<AuthProvider><AuthActions /></AuthProvider>);

    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('verify your email'));

    expect(authClient.auth.signOut).toHaveBeenCalled();
  });

  it('sends password resets back to the update-password page', async () => {
    authClient.auth.resetPasswordForEmail.mockResolvedValue({ error: null });
    render(<AuthProvider><AuthActions /></AuthProvider>);

    fireEvent.click(screen.getByRole('button', { name: 'Reset password' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('reset-sent'));

    expect(authClient.auth.resetPasswordForEmail).toHaveBeenCalledWith('player@gmail.com', {
      redirectTo: `${window.location.origin}/auth/update-password`,
    });
  });

  it('starts GitHub OAuth through Supabase with a local callback', async () => {
    authClient.auth.signInWithOAuth.mockResolvedValue({ data: {}, error: null });
    render(<AuthProvider><AuthActions /></AuthProvider>);

    fireEvent.click(screen.getByRole('button', { name: 'Continue with GitHub' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('oauth-started'));

    expect(authClient.auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: 'github',
      options: {
        redirectTo: `${window.location.origin}/auth/callback?redirectTo=%2F&flow=login`,
      },
    });
  });

  it('starts Google OAuth with the requested local signup destination', async () => {
    window.history.replaceState({}, '', '/auth/signup?redirectTo=%2Fanalysis%3Fgame%3D123');
    authClient.auth.signInWithOAuth.mockResolvedValue({ data: {}, error: null });
    render(<AuthProvider><AuthActions /></AuthProvider>);

    fireEvent.click(screen.getByRole('button', { name: 'Continue with Google' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('oauth-started'));

    expect(authClient.auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/auth/callback?redirectTo=%2Fanalysis%3Fgame%3D123&flow=signup`,
      },
    });
  });

  it('rejects external OAuth redirect targets', () => {
    expect(getSafeRedirectPath('https://evil.example', window.location.origin, '/play')).toBe('/play');
    expect(getSafeRedirectPath('//evil.example/path', window.location.origin, '/play')).toBe('/play');
  });
});
