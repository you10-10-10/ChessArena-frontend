'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n/context';

export default function ResetPasswordPage() {
  const { resetPassword } = useAuth();
  const { t } = useI18n();
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setSent(false);
    setLoading(true);

    const result = await resetPassword(email);
    if (result.error) {
      setError(result.error.message);
    } else {
      setSent(true);
    }
    setLoading(false);
  };

  return (
    <section className="mx-auto flex min-h-[calc(100vh-12rem)] max-w-5xl items-center justify-center py-8">
      <div className="surface-card w-full max-w-lg rounded-[1.75rem] p-6 sm:p-9">
        <Link href="/" className="mb-6 inline-flex items-center gap-2 text-sm font-bold text-text-primary">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-accent text-white">♔</span>
          Chess<span className="text-accent-light">Arena</span>
        </Link>
        <p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-accent-light">{t('authEyebrow')}</p>
        <h1 className="mb-2 text-3xl font-semibold tracking-tight text-text-primary">Reset your password</h1>
        <p className="mb-6 text-sm leading-6 text-text-secondary">We’ll send a password reset link if an account exists for that email.</p>
        {error && <p role="alert" className="mb-4 rounded-xl border border-red-400/25 bg-red-400/10 p-3 text-sm text-red-200">{error}</p>}
        {sent && <p role="status" className="mb-4 rounded-xl border border-green-400/25 bg-green-400/10 p-3 text-sm text-green-200">If the account exists, reset instructions have been sent.</p>}
        <form onSubmit={handleSubmit} className="space-y-4">
          <label htmlFor="reset-email" className="block text-sm font-medium text-text-primary">{t('authEmail')}</label>
          <input
            id="reset-email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email"
            required
            className="w-full rounded-xl border border-text-secondary/15 bg-background-tertiary/80 px-4 py-3 text-text-primary"
          />
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-accent px-4 py-3.5 font-semibold text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? 'Sending…' : 'Send reset link'}
          </button>
        </form>
        <Link href="/auth/login" className="mt-6 inline-block text-sm font-medium text-accent-light hover:underline">{t('signIn')}</Link>
      </div>
    </section>
  );
}
