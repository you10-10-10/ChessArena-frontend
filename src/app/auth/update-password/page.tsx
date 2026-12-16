'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n/context';

export default function UpdatePasswordPage() {
  const router = useRouter();
  const { updatePassword } = useAuth();
  const { t } = useI18n();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (password.length < 8) {
      setError(t('authPasswordMinLength'));
      return;
    }
    if (password !== confirmPassword) {
      setError(t('authPasswordMismatch'));
      return;
    }

    setLoading(true);
    const result = await updatePassword(password);
    if (result.error) {
      setError(result.error.message);
      setLoading(false);
      return;
    }
    router.replace('/');
    router.refresh();
  };

  return (
    <section className="mx-auto flex min-h-[calc(100vh-12rem)] max-w-5xl items-center justify-center py-8">
      <div className="surface-card w-full max-w-lg rounded-[1.75rem] p-6 sm:p-9">
        <Link href="/" className="mb-6 inline-flex items-center gap-2 text-sm font-bold text-text-primary">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-accent text-white">♔</span>
          Chess<span className="text-accent-light">Arena</span>
        </Link>
        <p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-accent-light">{t('authEyebrow')}</p>
        <h1 className="mb-2 text-3xl font-semibold tracking-tight text-text-primary">Choose a new password</h1>
        <p className="mb-6 text-sm text-text-secondary">Use at least 8 characters.</p>
        {error && <p role="alert" className="mb-4 rounded-xl border border-red-400/25 bg-red-400/10 p-3 text-sm text-red-200">{error}</p>}
        <form onSubmit={handleSubmit} className="space-y-4">
          <label htmlFor="new-password" className="block text-sm font-medium text-text-primary">{t('authPassword')}</label>
          <input
            id="new-password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="new-password"
            minLength={8}
            required
            className="w-full rounded-xl border border-text-secondary/15 bg-background-tertiary/80 px-4 py-3 text-text-primary"
          />
          <label htmlFor="confirm-new-password" className="block text-sm font-medium text-text-primary">{t('authConfirmPassword')}</label>
          <input
            id="confirm-new-password"
            type="password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            autoComplete="new-password"
            minLength={8}
            required
            className="w-full rounded-xl border border-text-secondary/15 bg-background-tertiary/80 px-4 py-3 text-text-primary"
          />
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-accent px-4 py-3.5 font-semibold text-white transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? 'Updating…' : 'Update password'}
          </button>
        </form>
        <Link href="/auth/login" className="mt-6 inline-block text-sm font-medium text-accent-light hover:underline">{t('signIn')}</Link>
      </div>
    </section>
  );
}
