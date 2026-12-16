'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, ChessKing, LoaderCircle, LockKeyhole, Mail, LogIn, UserPlus, UserRound } from 'lucide-react';
import AuthField from '@/components/auth/AuthField';
import { useAuth } from '@/lib/auth';
import { OAUTH_PROVIDERS } from '@/lib/auth/providers';
import { GithubBrandIcon, GoogleBrandIcon } from '@/components/BrandIcons';
import { useI18n } from '@/lib/i18n/context';

export default function SignUpPage() {
  const router = useRouter();
  const { signUp, signInWithOAuth } = useAuth();
  const { t } = useI18n();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [confirmPasswordVisible, setConfirmPasswordVisible] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<'google' | 'github' | null>(null);

  const handleOAuth = async (provider: 'google' | 'github') => {
    setOauthLoading(provider);
    setError('');
    setSuccess('');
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
    setSuccess('');

    if (password !== confirmPassword) {
      setError(t('authPasswordMismatch'));
      setLoading(false);
      return;
    }

    if (password.length < 8) {
      setError(t('authPasswordMinLength'));
      setLoading(false);
      return;
    }

    if (username.trim().length < 3) {
      setError(t('authUsernameMinLength'));
      setLoading(false);
      return;
    }

    if (!/^[a-zA-Z0-9_]{3,20}$/.test(username.trim())) {
      setError(t('authUsernameFormat'));
      setLoading(false);
      return;
    }

    const result = await signUp(email, password, username.trim().toLowerCase());
    if (result.error) {
      const message = result.error.message;
      if (/username.*(taken|already)|duplicate key|23505/i.test(message)) {
        setError(t('authUsernameTaken'));
      } else if (/rate.?limit|too many requests/i.test(message)) {
        setError(t('authSignupRateLimited'));
      } else {
        setError(message);
      }
      setLoading(false);
    } else if (result.needsEmailConfirmation) {
      setSuccess(t('authEmailVerification'));
      setLoading(false);
    } else {
      router.push('/play');
      router.refresh();
    }
  };

  return (
    <section className="mx-auto grid min-h-[calc(100vh-12rem)] max-w-5xl items-center gap-8 py-8 lg:grid-cols-[0.9fr_1.1fr]">
      <div className="relative hidden min-h-[620px] overflow-hidden rounded-[2rem] border border-text-secondary/10 bg-gradient-to-br from-[#1a3024] via-[#14221c] to-[#101916] p-10 lg:flex lg:flex-col lg:justify-between">
        <div aria-hidden="true" className="absolute -end-24 -top-20 h-80 w-80 rounded-full bg-accent/20 blur-3xl" />
        <div className="relative">
          <div className="mb-12 grid h-14 w-14 place-items-center rounded-2xl bg-accent text-white shadow-glow-accent">
            <ChessKing className="h-7 w-7" aria-hidden="true" />
          </div>
          <p className="mb-3 text-xs font-bold uppercase tracking-[0.24em] text-accent-light">{t('authEyebrow')}</p>
          <h2 className="max-w-sm text-4xl font-semibold leading-tight tracking-tight text-text-primary">
            {t('authSignUpTitle')}
          </h2>
          <p className="mt-4 max-w-sm leading-7 text-text-secondary">{t('authSignUpSubtitle')}</p>
        </div>
        <div className="relative grid grid-cols-3 gap-3" aria-hidden="true">
          {['♜', '♞', '♝', '♛', '♚', '♟'].map((piece, index) => (
            <div key={`${piece}-${index}`} className={`grid aspect-square place-items-center rounded-2xl text-5xl ${index % 2 ? 'bg-[#25392d] text-[#c7d7bd]' : 'bg-[#d7dfca] text-[#26372d]'}`}>
              {piece}
            </div>
          ))}
        </div>
      </div>

      <div className="surface-card mx-auto w-full max-w-xl rounded-[1.75rem] p-6 sm:p-9">
        <div className="mb-7">
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-accent-light">{t('authEyebrow')}</p>
          <h1 className="text-3xl font-semibold tracking-tight text-text-primary">{t('authSignUpTitle')}</h1>
          <p className="mt-2 text-sm leading-6 text-text-secondary">{t('authSignUpSubtitle')}</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="rounded-xl border border-red-400/25 bg-red-400/10 p-3 text-sm text-red-200" role="alert">
              <p>{error}</p>
              {/rate.?limit|too many requests/i.test(error) && (
                <div className="mt-3 flex flex-wrap gap-3">
                  <Link href="/auth/login" className="underline underline-offset-4 hover:text-white">{t('signIn')}</Link>
                  <Link href="/play" className="underline underline-offset-4 hover:text-white">{t('localPlay')}</Link>
                </div>
              )}
            </div>
          )}
          {success && (
            <div role="status" className="rounded-xl border border-green-400/25 bg-green-400/10 p-4 text-sm text-green-200">
              <p className="font-semibold">{t('authCheckEmail')}</p>
              <p className="mt-1 leading-6">{success}</p>
              <Link href="/auth/login" className="mt-3 inline-flex items-center gap-2 font-semibold underline underline-offset-4">
                <LogIn className="h-4 w-4" aria-hidden="true" />
                {t('signIn')}
              </Link>
            </div>
          )}

          <AuthField
            id="username"
            label={t('authUsername')}
            icon={UserRound}
            value={username}
            onChange={setUsername}
            required
            minLength={3}
            maxLength={20}
            pattern="^[a-zA-Z0-9_]+$"
            autoComplete="username"
            hint={t('authUsernameHint')}
          />
          <AuthField
            id="email"
            type="email"
            label={t('authEmail')}
            icon={Mail}
            value={email}
            onChange={setEmail}
            required
            autoComplete="email"
            hint={t('authAcademicRecommendation')}
          />
          <AuthField
            id="password"
            type="password"
            label={t('authPassword')}
            icon={LockKeyhole}
            value={password}
            onChange={setPassword}
            required
            minLength={8}
            autoComplete="new-password"
            passwordVisibility={{
              visible: passwordVisible,
              onToggle: () => setPasswordVisible((visible) => !visible),
            }}
          />
          <AuthField
            id="confirmPassword"
            type="password"
            label={t('authConfirmPassword')}
            icon={LockKeyhole}
            value={confirmPassword}
            onChange={setConfirmPassword}
            required
            autoComplete="new-password"
            passwordVisibility={{
              visible: confirmPasswordVisible,
              onToggle: () => setConfirmPasswordVisible((visible) => !visible),
            }}
          />

          <button
            type="submit"
            disabled={loading}
            className="arena-button-primary w-full py-3.5 text-base shadow-lg shadow-black/15"
          >
            {loading
              ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
              : <UserPlus className="h-4 w-4" aria-hidden="true" />}
            {loading ? t('authCreatingAccount') : t('authCreateAccount')}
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
          <p>{t('authAlreadyHaveAccount')} <Link href="/auth/login" className="inline-flex items-center gap-1 font-semibold text-accent-light hover:underline"><LogIn className="h-4 w-4" aria-hidden="true" />{t('signIn')}</Link></p>
        </div>

        <div className="mt-5 border-t border-text-secondary/10 pt-5 text-center">
          <Link href="/" className="inline-flex items-center gap-2 text-sm text-text-secondary transition-colors hover:text-text-primary">
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
            {t('authBackHome')}
          </Link>
        </div>
      </div>
    </section>
  );
}