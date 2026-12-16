'use client';

import { useI18n } from '@/lib/i18n/context';
import { Globe, Monitor, Moon, Volume2 } from 'lucide-react';
import type { Language } from '@/lib/i18n/translations';

export default function SettingsPage() {
  const { language, setLanguage, t } = useI18n();

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 text-text-primary">
      <header className="mb-8">
        <h1 className="text-3xl font-bold md:text-4xl">{t('settingsTitle')}</h1>
        <p className="mt-1 text-text-secondary">{t('settingsDesc')}</p>
      </header>

      <div className="space-y-6">
        {/* Language Settings */}
        <div className="surface-card rounded-2xl p-6">
          <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
            <Globe className="w-5 h-5 text-accent" />
            {t('language')}
          </h2>
          <p className="text-sm text-text-secondary mb-4">
            {t('settingsLanguageDescription')}
          </p>
          <div className="max-w-xs">
            <label className="block text-xs font-semibold uppercase tracking-wider text-text-secondary mb-2">
              {t('language')}
            </label>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as Language)}
              className="w-full rounded-xl border border-text-secondary/20 bg-background-tertiary px-4 py-3 text-text-primary font-semibold"
            >
              <option value="en">English (LTR)</option>
              <option value="fr">Français (LTR)</option>
              <option value="ar">العربية (RTL)</option>
            </select>
          </div>
        </div>

        {/* Board & Audio Preferences */}
        <div className="surface-card rounded-2xl p-6">
          <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
            <Monitor className="w-5 h-5 text-accent" />
            {t('boardPreferences')}
          </h2>
          <div className="space-y-4">
            <label className="flex min-h-12 items-center justify-between gap-4 rounded-xl border border-text-secondary/10 bg-background-tertiary p-3">
              <span className="flex items-center gap-3 text-sm font-medium">
                <Volume2 className="h-4 w-4 text-accent-light" aria-hidden="true" />
                {t('enableSounds')}
              </span>
              <input type="checkbox" defaultChecked className="w-4 h-4 accent-accent" />
            </label>
            <label className="flex min-h-12 items-center justify-between gap-4 rounded-xl border border-text-secondary/10 bg-background-tertiary p-3">
              <span className="flex items-center gap-3 text-sm font-medium">
                <Moon className="h-4 w-4 text-accent-light" aria-hidden="true" />
                {t('darkMode')}
              </span>
              <input type="checkbox" defaultChecked disabled className="w-4 h-4 accent-accent" />
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}
