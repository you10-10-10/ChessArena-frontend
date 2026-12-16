'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bell,
  Check,
  ChevronRight,
  ChessKnight,
  Clock3,
  Gamepad2,
  LoaderCircle,
  Settings2,
  Shield,
  UserRound,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useAuth } from '@/lib/auth';
import {
  type NotificationCategory,
  type NotificationFilter,
  type NotificationSoundPreferences,
  useNotifications,
} from '@/lib/notifications/NotificationContext';
import { useI18n } from '@/lib/i18n/context';
import { cn } from '@/lib/utils';

const FILTERS: Array<{ value: NotificationFilter; translation: string }> = [
  { value: 'all', translation: 'notificationsAll' },
  { value: 'friends', translation: 'notificationsFriends' },
  { value: 'invitations', translation: 'notificationsInvitations' },
  { value: 'games', translation: 'notificationsGames' },
  { value: 'system', translation: 'notificationsSystem' },
];

const SOUND_EVENTS: Array<{ value: NotificationCategory; translation: string }> = [
  { value: 'friends', translation: 'notificationSoundFriends' },
  { value: 'invitations', translation: 'notificationSoundInvitations' },
  { value: 'games', translation: 'notificationSoundGames' },
  { value: 'system', translation: 'notificationSoundSystem' },
];

function categoryIcon(category: NotificationCategory) {
  if (category === 'friends') return UserRound;
  if (category === 'invitations') return ChessKnight;
  if (category === 'games') return Gamepad2;
  return Shield;
}

function formatRelativeDate(value: string, language: string) {
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return '';
  const elapsedMinutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60_000));
  if (elapsedMinutes < 1) return new Intl.RelativeTimeFormat(language, { numeric: 'auto' }).format(0, 'minute');
  if (elapsedMinutes < 60) return new Intl.RelativeTimeFormat(language, { numeric: 'auto' }).format(-elapsedMinutes, 'minute');
  const elapsedHours = Math.floor(elapsedMinutes / 60);
  if (elapsedHours < 24) return new Intl.RelativeTimeFormat(language, { numeric: 'auto' }).format(-elapsedHours, 'hour');
  return new Intl.DateTimeFormat(language, { dateStyle: 'medium' }).format(timestamp);
}

export default function NotificationCenter() {
  const { user } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const { t, language } = useI18n();
  const {
    notifications,
    unreadCount,
    loading,
    loadError,
    realtimeStatus,
    sound,
    soundError,
    refresh,
    markAllRead,
    respondToFriendRequest,
    respondToInvitation,
    updateSound,
    updateSoundEvent,
    testSound,
  } = useNotifications();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<NotificationFilter>('all');
  const [showSettings, setShowSettings] = useState(false);
  const [actionId, setActionId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  const filteredNotifications = useMemo(() => filter === 'all'
    ? notifications
    : notifications.filter((notification) => notification.category === filter), [filter, notifications]);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const handleScroll = () => setOpen(false);
    const handlePointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        rootRef.current?.querySelector<HTMLButtonElement>('[data-notification-trigger]')?.focus();
      }
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('scroll', handleScroll);
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const togglePanel = () => {
    const nextOpen = !open;
    setOpen(nextOpen);
    setActionError(null);
    if (nextOpen) {
      markAllRead();
      void refresh();
    }
  };

  const handleFriendAction = async (id: string, action: 'accept' | 'decline') => {
    setActionId(id);
    setActionError(null);
    try {
      await respondToFriendRequest(id, action);
    } catch (error) {
      console.error('Unable to respond to friend request:', error);
      setActionError(error instanceof Error ? error.message : t('notificationsLoadError'));
    } finally {
      setActionId(null);
    }
  };

  const handleInvitationAction = async (id: string, action: 'accept' | 'decline') => {
    setActionId(id);
    setActionError(null);
    try {
      const gameId = await respondToInvitation(id, action);
      if (gameId) {
        setOpen(false);
        router.push(`/game/${encodeURIComponent(gameId)}`);
      }
    } catch (error) {
      console.error('Unable to respond to game invitation:', error);
      setActionError(error instanceof Error ? error.message : t('notificationsLoadError'));
    } finally {
      setActionId(null);
    }
  };

  if (!user) return null;

  return (
    <div ref={rootRef} className="relative z-[80]">
      <button
        type="button"
        data-notification-trigger
        aria-label={unreadCount > 0 ? `${t('notifications')} (${unreadCount})` : t('notifications')}
        aria-expanded={open}
        aria-controls="global-notification-panel"
        onClick={togglePanel}
        className="relative grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-text-secondary/10 bg-background-secondary text-text-secondary transition-colors hover:border-accent/30 hover:bg-background-tertiary hover:text-text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
      >
        <Bell className="h-[18px] w-[18px]" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -end-1 -top-1 min-w-5 rounded-full bg-red-500 px-1 text-center text-[10px] font-bold leading-5 text-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <section
          id="global-notification-panel"
          role="dialog"
          aria-label={t('notificationsTitle')}
          className="fixed inset-x-2 top-16 z-[90] mx-auto flex max-h-[min(42rem,calc(100dvh-5rem))] w-auto flex-col overflow-hidden rounded-2xl border border-text-secondary/15 bg-background-secondary shadow-2xl sm:inset-x-auto sm:end-4 sm:w-[min(27rem,calc(100vw-2rem))]"
        >
          <header className="flex items-center justify-between gap-3 border-b border-text-secondary/10 px-4 py-3.5">
            <div className="min-w-0">
              <h2 className="truncate text-base font-bold text-text-primary">{t('notificationsTitle')}</h2>
              <p className={cn(
                'mt-0.5 flex items-center gap-1.5 text-[11px]',
                realtimeStatus === 'connected' ? 'text-emerald-400' : 'text-text-secondary',
              )}>
                <span className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  realtimeStatus === 'connected' ? 'bg-emerald-400' : 'bg-text-secondary/50',
                )} aria-hidden="true" />
                {t(realtimeStatus === 'connected'
                  ? 'notificationRealtimeConnected'
                  : realtimeStatus === 'partial'
                    ? 'notificationRealtimePartial'
                    : 'notificationRealtimeOffline')}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setShowSettings((shown) => !shown);
                  setActionError(null);
                }}
                aria-label={t('notificationSettings')}
                aria-expanded={showSettings}
                className="grid h-9 w-9 place-items-center rounded-lg text-text-secondary hover:bg-background-tertiary hover:text-text-primary"
              >
                <Settings2 className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={t('navigationCloseMenu')}
                className="grid h-9 w-9 place-items-center rounded-lg text-text-secondary hover:bg-background-tertiary hover:text-text-primary"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </header>

          {showSettings ? (
            <SoundSettings
              sound={sound}
              soundError={soundError}
              onChange={updateSound}
              onChangeEvent={updateSoundEvent}
              onTest={testSound}
              t={t}
            />
          ) : (
            <>
              <div className="flex items-center gap-1 overflow-x-auto border-b border-text-secondary/10 px-3 py-2">
                {FILTERS.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    aria-pressed={filter === item.value}
                    onClick={() => setFilter(item.value)}
                    className={cn(
                      'shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors',
                      filter === item.value
                        ? 'bg-accent/15 text-accent-light'
                        : 'text-text-secondary hover:bg-background-tertiary hover:text-text-primary',
                    )}
                  >
                    {t(item.translation)}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={markAllRead}
                  disabled={unreadCount === 0}
                  className="ms-auto shrink-0 rounded-lg p-2 text-text-secondary hover:bg-background-tertiary hover:text-text-primary disabled:cursor-default disabled:opacity-40"
                  aria-label={t('notificationsMarkAllRead')}
                  title={t('notificationsMarkAllRead')}
                >
                  <Check className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {loadError && (
                <div role="alert" className="flex items-center justify-between gap-2 border-b border-red-500/20 bg-red-500/10 px-4 py-2.5 text-xs text-red-300">
                  <span>{t('notificationsLoadError')}</span>
                  <button type="button" onClick={() => void refresh()} className="shrink-0 font-semibold underline">
                    {t('notificationsRetry')}
                  </button>
                </div>
              )}
              {actionError && (
                <p role="alert" className="border-b border-red-500/20 bg-red-500/10 px-4 py-2.5 text-xs text-red-300">
                  {actionError}
                </p>
              )}

              <div className="min-h-40 flex-1 overflow-y-auto overscroll-contain p-2">
                {loading && notifications.length === 0 ? (
                  <p role="status" className="flex min-h-40 items-center justify-center gap-2 text-sm text-text-secondary">
                    <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                    {t('notificationLoading')}
                  </p>
                ) : filteredNotifications.length === 0 ? (
                  <p className="flex min-h-40 items-center justify-center px-6 text-center text-sm text-text-secondary">
                    {t('notificationsEmpty')}
                  </p>
                ) : (
                  <ul className="space-y-1">
                    {filteredNotifications.map((notification) => {
                      const Icon = categoryIcon(notification.category);
                      const isPending = Boolean(notification.action);
                      return (
                        <li key={notification.id}>
                          <article className={cn(
                            'rounded-xl border p-3 transition-colors',
                            isPending
                              ? 'border-accent/25 bg-accent/5'
                              : 'border-transparent hover:border-text-secondary/10 hover:bg-background-tertiary/70',
                          )}>
                            <div className="flex items-start gap-3">
                              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-background-tertiary text-accent-light">
                                <Icon className="h-4 w-4" aria-hidden="true" />
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-start justify-between gap-2">
                                  <h3 className="text-sm font-semibold text-text-primary">{notification.title}</h3>
                                  <time
                                    dateTime={notification.createdAt}
                                    className="shrink-0 pt-0.5 text-[10px] text-text-secondary"
                                  >
                                    {formatRelativeDate(notification.createdAt, language)}
                                  </time>
                                </div>
                                <p className="mt-0.5 break-words text-xs text-text-secondary">{notification.description}</p>
                                {notification.action?.type === 'friend' && (
                                  <div className="mt-3 flex flex-wrap gap-2">
                                    <button
                                      type="button"
                                      onClick={() => void handleFriendAction(notification.action!.id, 'accept')}
                                      disabled={actionId === notification.action.id}
                                      className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-accent px-3 text-xs font-semibold text-white hover:bg-accent-hover disabled:opacity-50"
                                    >
                                      {actionId === notification.action.id
                                        ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                        : <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                                      {t('notificationAccept')}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void handleFriendAction(notification.action!.id, 'decline')}
                                      disabled={actionId === notification.action.id}
                                      className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-text-secondary/15 px-3 text-xs font-semibold text-text-secondary hover:bg-background-tertiary hover:text-text-primary disabled:opacity-50"
                                    >
                                      {t('notificationDecline')}
                                    </button>
                                  </div>
                                )}
                                {notification.action?.type === 'invitation' && (
                                  <div className="mt-3 flex flex-wrap gap-2">
                                    <button
                                      type="button"
                                      onClick={() => void handleInvitationAction(notification.action!.id, 'accept')}
                                      disabled={actionId === notification.action.id}
                                      className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-accent px-3 text-xs font-semibold text-white hover:bg-accent-hover disabled:opacity-50"
                                    >
                                      {actionId === notification.action.id
                                        ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                        : <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                                      {t('notificationAccept')}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void handleInvitationAction(notification.action!.id, 'decline')}
                                      disabled={actionId === notification.action.id}
                                      className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-text-secondary/15 px-3 text-xs font-semibold text-text-secondary hover:bg-background-tertiary hover:text-text-primary disabled:opacity-50"
                                    >
                                      {t('notificationDecline')}
                                    </button>
                                  </div>
                                )}
                                {!isPending && notification.category === 'games' && (
                                  <Link
                                    href={notification.href}
                                    onClick={() => setOpen(false)}
                                    className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-accent-light hover:underline"
                                  >
                                    {t('notificationOpenGame')}
                                    <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
                                  </Link>
                                )}
                              </div>
                            </div>
                          </article>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
              <footer className="flex items-center justify-between gap-2 border-t border-text-secondary/10 px-4 py-2.5 text-[11px] text-text-secondary">
                <span>{notifications.length} {t('notifications').toLocaleLowerCase(language)}</span>
                <span className="inline-flex items-center gap-1">
                  <Clock3 className="h-3 w-3" aria-hidden="true" />
                  {t('notificationHistoryNote')}
                </span>
              </footer>
            </>
          )}
        </section>
      )}
    </div>
  );
}

function SoundSettings({
  sound,
  soundError,
  onChange,
  onChangeEvent,
  onTest,
  t,
}: {
  sound: NotificationSoundPreferences;
  soundError: string | null;
  onChange: (update: Partial<NotificationSoundPreferences>) => void;
  onChangeEvent: (event: NotificationCategory, enabled: boolean) => void;
  onTest: () => void;
  t: (key: string) => string;
}) {
  return (
    <div className="space-y-4 overflow-y-auto p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm font-semibold">
          {sound.muted ? <VolumeX className="h-4 w-4 text-text-secondary" /> : <Volume2 className="h-4 w-4 text-accent-light" />}
          {t('notificationSound')}
        </div>
        <label className="inline-flex items-center gap-2 text-xs text-text-secondary">
          <input
            type="checkbox"
            checked={sound.muted}
            onChange={(event) => onChange({ muted: event.target.checked })}
            className="accent-accent"
          />
          {t('notificationMute')}
        </label>
      </div>

      <label className="block space-y-2 text-xs font-medium text-text-secondary">
        <span className="flex justify-between">
          <span>{t('notificationVolume')}</span>
          <span>{Math.round(sound.volume * 100)}%</span>
        </span>
        <input
          type="range"
          min="0"
          max="1"
          step="0.05"
          value={sound.volume}
          onChange={(event) => onChange({ volume: Number(event.target.value) })}
          aria-label={t('notificationVolume')}
          className="w-full accent-accent"
        />
      </label>

      <fieldset className="space-y-2 rounded-xl border border-text-secondary/10 p-3">
        <legend className="px-1 text-xs font-semibold text-text-secondary">{t('notificationSettings')}</legend>
        {SOUND_EVENTS.map((event) => (
          <label key={event.value} className="flex items-center justify-between gap-3 text-sm text-text-primary">
            {t(event.translation)}
            <input
              type="checkbox"
              checked={sound.events[event.value]}
              onChange={(change) => onChangeEvent(event.value, change.target.checked)}
              className="accent-accent"
            />
          </label>
        ))}
      </fieldset>

      <button
        type="button"
        onClick={onTest}
        className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-text-secondary/15 px-3 text-sm font-semibold text-text-primary hover:bg-background-tertiary"
      >
        <Volume2 className="h-4 w-4" aria-hidden="true" />
        {t('notificationTestSound')}
      </button>
      {soundError && <p role="alert" className="text-xs text-red-300">{soundError}</p>}
    </div>
  );
}

export function NotificationToasts() {
  const { toasts, dismissToast } = useNotifications();
  const { t } = useI18n();
  return (
    <div
      aria-live="polite"
      aria-relevant="additions"
      className="pointer-events-none fixed inset-x-3 bottom-3 z-[100] mx-auto flex max-w-md flex-col gap-2 sm:inset-x-auto sm:end-5 sm:w-[min(24rem,calc(100vw-2rem))]"
    >
      {toasts.map((toast) => {
        const Icon = categoryIcon(toast.category);
        return (
          <article
            key={toast.id}
            className="pointer-events-auto flex items-start gap-3 rounded-2xl border border-text-secondary/15 bg-background-secondary/95 p-3 shadow-2xl backdrop-blur-xl motion-safe:animate-slide-up"
          >
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent-light">
              <Icon className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <Link href={toast.href} className="block text-sm font-semibold text-text-primary hover:text-accent-light">
                {toast.title}
              </Link>
              <p className="mt-0.5 line-clamp-2 text-xs text-text-secondary">{toast.description}</p>
            </div>
            <button
              type="button"
              aria-label={t('notificationDismiss')}
              onClick={() => dismissToast(toast.id)}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-text-secondary hover:bg-background-tertiary hover:text-text-primary"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </article>
        );
      })}
    </div>
  );
}
