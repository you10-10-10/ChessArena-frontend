'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, ChessKing, KeyRound, LoaderCircle, LockKeyhole, LogIn, Mail } from 'lucide-react';
import AuthField from '@/components/auth/AuthField';
import { useAuth } from '@/lib/auth';
import { OAUTH_PROVIDERS } from '@/lib/auth/providers';
import { GithubBrandIcon, GoogleBrandIcon } from '@/components/BrandIcons';
import { useI18n } from '@/lib/i18n/context';

export default function LoginPage() {
  const router = useRouter();
  const { signIn, signInWithOAuth } = useAuth();
  const { t } = useI18n();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<'google' | 'github' | null>(null);

  const handleOAuth = async (provider: 'google' | 'github') => {
    setOauthLoading(provider);
    setError('');
    try {
      const result = await signInWithOAuth(provider);
      if (result.error) {
        console.error(`Unable to start ${provider} sign-in:`, result.error);
        setError(t('authOAuthLaunchError'));
        setOauthLoading(null);
      }
    } catch (oauthError) {
      console.error(`Unable to start ${provider} sign-in:`, oauthError);
      setError(t('authOAuthLaunchError'));
      setOauthLoading(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    const result = await signIn(email, password);
    if (result.error) {
      setError(result.error.message);
      setLoading(false);
    } else {
      const requestedPath = new URLSearchParams(window.location.search).get('redirectTo');
      const redirectTo = requestedPath && /^\/(?![\\/])/.test(requestedPath)
        ? requestedPath
        : '/';
      router.push(redirectTo);
      router.refresh();
    }
  };

  return (
    <section className="mx-auto grid min-h-[calc(100vh-12rem)] max-w-5xl items-center gap-8 py-8 lg:grid-cols-[1.1fr_0.9fr]">
      <div className="surface-card mx-auto w-full max-w-xl rounded-[1.75rem] p-6 sm:p-9">
        <div className="mb-7">
          <p className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-accent-light">
            <ChessKing className="h-4 w-4" aria-hidden="true" />
            {t('authEyebrow')}
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-text-primary">{t('authLoginTitle')}</h1>
          <p className="mt-2 text-sm leading-6 text-text-secondary">{t('authLoginSubtitle')}</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div role="alert" className="rounded-xl border border-red-400/25 bg-red-400/10 p-3 text-sm text-red-200">
              {error}
            </div>
          )}

          <AuthField
            id="email"
            type="email"
            label={t('authEmail')}
            icon={Mail}
            value={email}
            onChange={setEmail}
            required
            autoComplete="email"
          />
          <AuthField
            id="password"
            type="password"
            label={t('authPassword')}
            icon={LockKeyhole}
            value={password}
            onChange={setPassword}
            required
            autoComplete="current-password"
            passwordVisibility={{
              visible: passwordVisible,
              onToggle: () => setPasswordVisible((visible) => !visible),
            }}
          />

          <div className="flex items-center justify-end">
            <Link href="/auth/reset-password" className="inline-flex items-center gap-1.5 text-sm font-medium text-accent-light hover:underline">
              <KeyRound className="h-4 w-4" aria-hidden="true" />
              {t('authForgotPassword')}
            </Link>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="arena-button-primary w-full py-3.5 text-base shadow-lg shadow-black/15"
          >
            {loading
              ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
              : <LogIn className="h-4 w-4" aria-hidden="true" />}
            {loading ? t('authSigningIn') : t('signIn')}
          </button>
        </form>

        <section className="mt-5" aria-label={t('authAlternativeSignIn')}>
          <div className="mb-4 flex items-center gap-3">
            <div className="h-px flex-1 bg-text-secondary/15" />
            <span className="text-xs text-text-secondary">{t('authOrContinueWith')}</span>
            <div className="h-px flex-1 bg-text-secondary/15" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {OAUTH_PROVIDERS.map((provider) => (
              <button
                key={provider}
                type="button"
                onClick={() => void handleOAuth(provider)}
                disabled={oauthLoading !== null || loading}
                className="arena-button-secondary w-full min-h-12 py-3"
              >
                {oauthLoading === provider
                  ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                  : provider === 'google'
                    ? <GoogleBrandIcon className="h-4 w-4" />
                    : <GithubBrandIcon className="h-4 w-4" />}
                {oauthLoading === provider
                  ? t('authConnecting')
                  : provider === 'google' ? t('authContinueGoogle') : t('authContinueGitHub')}
              </button>
            ))}
          </div>
        </section>

        <div className="mt-6 text-center text-sm text-text-secondary">
          <p>{t('authNoAccount')} <Link href="/auth/signup" className="font-semibold text-accent-light hover:underline">{t('register')}</Link></p>
        </div>

        <div className="mt-5 border-t border-text-secondary/10 pt-5 text-center">
          <Link href="/" className="inline-flex items-center gap-2 text-sm text-text-secondary transition-colors hover:text-text-primary">
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
            {t('authBackHome')}
          </Link>
        </div>
      </div>

      <div className="relative hidden min-h-[620px] overflow-hidden rounded-[2rem] border border-text-secondary/10 bg-gradient-to-br from-[#1a3024] via-[#14221c] to-[#101916] p-10 lg:flex lg:flex-col lg:justify-between">
        <div aria-hidden="true" className="absolute -start-20 -top-20 h-80 w-80 rounded-full bg-accent/20 blur-3xl" />
        <div className="relative">
          <div className="mb-12 grid h-14 w-14 place-items-center rounded-2xl bg-accent text-white shadow-glow-accent">
            <ChessKing className="h-7 w-7" aria-hidden="true" />
          </div>
          <p className="mb-3 text-xs font-bold uppercase tracking-[0.24em] text-accent-light">{t('authEyebrow')}</p>
          <h2 className="max-w-sm text-4xl font-semibold leading-tight tracking-tight text-text-primary">
            {t('authLoginTitle')}
          </h2>
          <p className="mt-4 max-w-sm leading-7 text-text-secondary">{t('authLoginSubtitle')}</p>
        </div>
        <div className="relative grid grid-cols-3 gap-3" aria-hidden="true">
          {['♜', '♞', '♝', '♛', '♚', '♟'].map((piece, index) => (
            <div key={`${piece}-${index}`} className={`grid aspect-square place-items-center rounded-2xl text-5xl ${index % 2 ? 'bg-[#25392d] text-[#c7d7bd]' : 'bg-[#d7dfca] text-[#26372d]'}`}>
              {piece}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}