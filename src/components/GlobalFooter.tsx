'use client';

import { useI18n } from '@/lib/i18n/context';

export default function GlobalFooter() {
  const { t } = useI18n();

  return (
    <footer className="border-t border-text-secondary/10 bg-background-secondary/70 px-4 py-6 text-center text-sm text-text-secondary">
      <p>{t('footerCopyright')}</p>
    </footer>
  );
}
