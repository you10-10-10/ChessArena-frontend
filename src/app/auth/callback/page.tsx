'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, CircleAlert, CheckCircle2, LoaderCircle } from 'lucide-react';
import { useI18n } from '@/lib/i18n/context';
import { supabase } from '@/lib/supabase/client';
import { getSafeRedirectPath } from '@/lib/auth/providers';

type CallbackStatus = 'processing' | 'success' | 'cancelled' | 'error';

interface CallbackOutcome {
  status: Exclude<CallbackStatus, 'processing'>;
  flow: 'login' | 'signup';
  redirectTo: string;
}

async function completeOAuthCallback(): Promise<CallbackOutcome> {
  const callbackUrl = new URL(window.location.href);
  const flow = callbackUrl.searchParams.get('flow') === 'signup' ? 'signup' : 'login';
  const fallback = flow === 'signup' ? '/play' : '/';
  const redirectTo = getSafeRedirectPath(callbackUrl.searchParams.get('redirectTo'), callbackUrl.origin, fallback);
  const error = callbackUrl.searchParams.get('error')?.toLowerCase();
  const errorCode = callbackUrl.searchParams.get('error_code')?.toLowerCase();
  const errorDescription = callbackUrl.searchParams.get('error_description')?.toLowerCase() ?? '';

  if (error || errorCode) {
    const cancelled = error === 'access_denied'
      || errorCode === 'user_cancelled'
      || errorCode === 'user_canceled'
      || /cancel|denied/.test(errorDescription);
    return { status: cancelled ? 'cancelled' : 'error', flow, redirectTo };
  }

  if (!supabase) {
    return { status: 'error', flow, redirectTo };
  }

  try {
    const code = callbackUrl.searchParams.get('code');
    if (!code) throw new Error('OAuth callback did not include an authorization code.');

    const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
    if (exchangeError) throw exchangeError;

    const { data, error: sessionError } = await supabase.auth.getSession();
    if (sessionError) throw sessionError;
    if (!data.session?.user.email_confirmed_at) {
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) throw signOutError;
      throw new Error('OAuth account has no verified email address.');
    }

    return { status: 'success', flow, redirectTo };
  } catch (callbackError) {
    console.error('Unable to complete OAuth callback:', callbackError);
    return { status: 'error', flow, redirectTo };
  }
}

export default function AuthCallbackPage() {
  const router = useRouter();
  const { t } = useI18n();
  const [status, setStatus] = useState<CallbackStatus>('processing');
  const [flow, setFlow] = useState<'login' | 'signup'>('login');
  const callbackPromise = useRef<Promise<CallbackOutcome> | null>(null);
  const redirectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let active = true;
    callbackPromise.current ??= completeOAuthCallback();

    void callbackPromise.current.then((outcome) => {
      if (!active) return;
      setFlow(outcome.flow);
      setStatus(outcome.status);
      if (outcome.status === 'success') {
        redirectTimer.current = setTimeout(() => {
          if (!active) return;
          router.replace(outcome.redirectTo);
          router.refresh();
        }, 700);
      }
    });

    return () => {
      active = false;
      if (redirectTimer.current) clearTimeout(redirectTimer.current);
    };
  }, [router]);

  const title = status === 'success'
    ? t('authOAuthSuccess')
    : status === 'cancelled'
      ? t('authOAuthCancelled')
      : status === 'error'
        ? t('authOAuthFailure')
        : t('authOAuthProcessing');
  const retryHref = flow === 'signup' ? '/auth/signup' : '/auth/login';

  return (
    <main className="mx-auto flex min-h-[50vh] max-w-lg items-center justify-center px-4 py-10 text-center">
      <section
        role={status === 'error' ? 'alert' : 'status'}
        aria-live="polite"
        className="surface-card w-full rounded-2xl p-7"
      >
        <div className={`mx-auto mb-4 grid h-12 w-12 place-items-center rounded-xl ${
          status === 'error' || status === 'cancelled'
            ? 'bg-red-400/10 text-red-300'
            : 'bg-accent/10 text-accent-light'
        }`}>
          {status === 'processing'
            ? <LoaderCircle className="h-6 w-6 animate-spin" aria-hidden="true" />
            : status === 'success'
              ? <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              : <CircleAlert className="h-6 w-6" aria-hidden="true" />}
        </div>
        <h1 className="text-xl font-semibold text-text-primary">{title}</h1>
        {status === 'success' && (
          <p className="mt-2 text-sm text-text-secondary">{t('authOAuthRedirecting')}</p>
        )}
        {(status === 'error' || status === 'cancelled') && (
          <Link
            href={retryHref}
            className="arena-button-secondary mt-5"
          >
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
            {t('authOAuthTryAgain')}
          </Link>
        )}
      </section>
    </main>
  );
}
