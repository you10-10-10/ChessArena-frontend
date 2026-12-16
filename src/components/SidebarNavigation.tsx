'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Award,
  BookOpen,
  ChessKing,
  ChessPawn,
  ChevronDown,
  Globe,
  House,
  LineChart,
  LogIn,
  LogOut,
  Menu,
  MessagesSquare,
  MoreHorizontal,
  Puzzle,
  Settings,
  Trophy,
  UsersRound,
  UserPlus,
  UserRound,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n/context';
import NotificationCenter from '@/components/NotificationCenter';
import type { Language } from '@/lib/i18n/translations';
import { cn } from '@/lib/utils';

const PRIMARY_NAV_HREFS = new Set(['/play', '/analysis', '/puzzles', '/learn', '/tournaments']);

export default function SidebarNavigation() {
  const { user, signOut } = useAuth();
  const { language, setLanguage, t } = useI18n();
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [navbarHidden, setNavbarHidden] = useState(false);
  const [signOutError, setSignOutError] = useState('');
  const headerRef = useRef<HTMLElement>(null);
  const mobileMenuButtonRef = useRef<HTMLButtonElement>(null);
  const moreMenuRef = useRef<HTMLDetailsElement>(null);

  const profileHref = user
    ? `/profile/${encodeURIComponent(String(user.user_metadata.username || user.email?.split('@')[0] || ''))}`
    : '/auth/login';
  const username = user?.user_metadata.username || user?.email?.split('@')[0] || '';
  const navItems = [
    { name: t('home'), href: '/', icon: House },
    { name: t('play'), href: '/play', icon: ChessPawn },
    { name: t('analysisNav'), href: '/analysis', icon: LineChart },
    { name: t('puzzles'), href: '/puzzles', icon: Puzzle },
    { name: t('learn'), href: '/learn', icon: BookOpen },
    { name: t('compete'), href: '/tournaments', icon: Trophy },
    { name: t('clubs'), href: '/clubs', icon: UsersRound },
    { name: t('leaderboard'), href: '/leaderboard', icon: Award },
    { name: t('community'), href: '/social', icon: MessagesSquare },
    { name: t('profile'), href: profileHref, icon: UserRound },
    { name: t('settings'), href: '/settings', icon: Settings },
  ];
  const primaryItems = navItems.filter((item) => PRIMARY_NAV_HREFS.has(item.href));
  const moreItems = navItems.filter(
    (item) => item.href !== '/' && !PRIMARY_NAV_HREFS.has(item.href),
  );
  const moreMenuActive = moreItems.some((item) =>
    pathname === item.href || pathname.startsWith(`${item.href}/`),
  );

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      void import('@/lib/chess/stockfishClient')
        .then(({ getStockfishClient }) => getStockfishClient())
        .catch((error: unknown) => console.error('Stockfish background initialization failed:', error));
    }, 1000);
    return () => window.clearTimeout(timeout);
  }, []);

  useEffect(() => {
    let lastY = window.scrollY;
    let direction = 0;
    let directionDistance = 0;
    let animationFrame = 0;
    const desktopQuery = window.matchMedia('(min-width: 768px)');

    const resetNavigation = () => {
      lastY = window.scrollY;
      direction = 0;
      directionDistance = 0;
      setNavbarHidden(false);
      if (window.innerWidth >= 768) setMobileMenuOpen(false);
    };

    const updateNavigation = () => {
      animationFrame = 0;
      const currentY = window.scrollY;
      const delta = currentY - lastY;
      lastY = currentY;

      if (!desktopQuery.matches || currentY <= 12) {
        direction = 0;
        directionDistance = 0;
        setNavbarHidden(false);
        return;
      }

      if (headerRef.current?.contains(document.activeElement)) {
        direction = 0;
        directionDistance = 0;
        setNavbarHidden(false);
        return;
      }

      if (delta === 0) return;
      const nextDirection = delta > 0 ? 1 : -1;
      if (nextDirection !== direction) {
        direction = nextDirection;
        directionDistance = 0;
      }
      directionDistance += Math.abs(delta);

      if (direction > 0 && currentY > 96 && directionDistance >= 24) {
        setNavbarHidden(true);
        directionDistance = 0;
      } else if (direction < 0 && directionDistance >= 12) {
        setNavbarHidden(false);
        directionDistance = 0;
      }
    };

    const onScroll = () => {
      if (animationFrame) return;
      animationFrame = window.requestAnimationFrame(updateNavigation);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', resetNavigation, { passive: true });
    desktopQuery.addEventListener('change', resetNavigation);

    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', resetNavigation);
      desktopQuery.removeEventListener('change', resetNavigation);
      if (animationFrame) window.cancelAnimationFrame(animationFrame);
    };
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
    if (moreMenuRef.current) moreMenuRef.current.open = false;
  }, [pathname]);

  useEffect(() => {
    if (!mobileMenuOpen) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setMobileMenuOpen(false);
      mobileMenuButtonRef.current?.focus();
    };

    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (!moreMenuRef.current?.contains(event.target as Node)) {
        if (moreMenuRef.current) moreMenuRef.current.open = false;
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !moreMenuRef.current?.open) return;
      moreMenuRef.current.open = false;
      moreMenuRef.current.querySelector('summary')?.focus();
    };

    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  async function handleSignOut() {
    setSignOutError('');
    try {
      await signOut();
      setMobileMenuOpen(false);
    } catch (error) {
      console.error('Unable to sign out:', error);
      setSignOutError('Unable to sign out. Please try again.');
    }
  }

  const isActive = (href: string) =>
    href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);

  const navigationLinkClass = (active: boolean) => cn(
    'flex min-h-10 items-center gap-2 rounded-xl px-2 text-sm font-medium transition-colors duration-150 lg:px-2.5',
    active
      ? 'bg-accent/15 text-accent-light ring-1 ring-inset ring-accent/25'
      : 'text-text-secondary hover:bg-background-tertiary hover:text-text-primary',
  );

  const languageSelect = (id: string, compact = false) => (
    <div className="flex items-center gap-2">
      <Globe className="h-4 w-4 shrink-0 text-accent-light" aria-hidden="true" />
      <label htmlFor={id} className="sr-only">{t('language')}</label>
      <select
        id={id}
        value={language}
        onChange={(event) => setLanguage(event.target.value as Language)}
        aria-label={t('language')}
        className={cn(
          'min-w-0 rounded-lg border border-text-secondary/15 bg-background-tertiary text-sm font-medium text-text-primary focus:outline-none',
          compact ? 'px-2.5 py-2' : 'px-2 py-1.5',
        )}
      >
        <option value="en">EN</option>
        <option value="fr">FR</option>
        <option value="ar">عربي</option>
      </select>
    </div>
  );

  return (
    <header
      ref={headerRef}
      aria-hidden={navbarHidden || undefined}
      inert={navbarHidden}
      className={cn(
        'sticky top-0 z-50 border-b border-text-secondary/10 bg-background/90 shadow-card backdrop-blur-xl transition-transform duration-200 motion-reduce:transition-none',
        navbarHidden && 'md:pointer-events-none md:-translate-y-full',
      )}
    >
      <div className="mx-auto flex min-h-14 max-w-[1600px] items-center gap-3 px-3 py-2 sm:px-5 lg:px-7">
        <Link
          href="/"
          aria-label={`${t('home')} — ChessArena`}
          className="flex shrink-0 items-center gap-2 rounded-lg"
        >
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent text-white shadow-card" aria-hidden="true">
            <ChessKing className="h-5 w-5" />
          </span>
          <span className="text-base font-bold tracking-tight text-text-primary sm:text-lg">
            Chess<span className="text-accent-light">Arena</span>
          </span>
        </Link>

        <nav
          aria-label={t('navigationPrimary')}
          className="hidden min-w-0 flex-1 items-center justify-center gap-1 md:flex"
        >
          {primaryItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                title={item.name}
                aria-label={item.name}
                aria-current={active ? 'page' : undefined}
                className={navigationLinkClass(active)}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="hidden xl:inline">{item.name}</span>
              </Link>
            );
          })}

          <details ref={moreMenuRef} className="relative shrink-0">
            <summary
              aria-label={t('navigationMoreLinks')}
              className={cn(
                navigationLinkClass(moreMenuActive),
                'cursor-pointer list-none [&::-webkit-details-marker]:hidden',
              )}
            >
              <MoreHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{t('navigationMore')}</span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </summary>
            <nav
              aria-label={t('navigationMoreLinks')}
              className="absolute end-0 top-full z-[60] mt-2 w-56 rounded-2xl border border-text-secondary/15 bg-background-secondary p-2 shadow-2xl"
            >
              {moreItems.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => {
                      if (moreMenuRef.current) moreMenuRef.current.open = false;
                    }}
                    className={cn(
                      'flex min-h-10 items-center gap-3 rounded-xl px-3 text-sm transition-colors',
                      active
                        ? 'bg-accent/15 text-accent-light'
                        : 'text-text-secondary hover:bg-background-tertiary hover:text-text-primary',
                    )}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    <span>{item.name}</span>
                  </Link>
                );
              })}
            </nav>
          </details>
        </nav>

        <div className="ms-auto hidden shrink-0 items-center gap-2 md:flex">
          {languageSelect('desktop-language')}
          {user ? (
            <div className="flex items-center gap-1 rounded-xl border border-text-secondary/10 bg-background-secondary/70 p-1">
              <NotificationCenter />
              <Link
                href={profileHref}
                aria-label={`${t('profile')}: ${username}`}
                title={username}
                className="flex min-h-9 items-center gap-2 rounded-lg px-2 text-sm font-semibold text-text-primary hover:bg-background-tertiary"
              >
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-accent/20 text-xs font-bold text-accent-light">
                  {(user.email ?? 'P').charAt(0).toUpperCase()}
                </span>
                <span className="hidden max-w-24 truncate lg:inline">{username}</span>
              </Link>
              <button
                type="button"
                onClick={handleSignOut}
                title={t('signOut')}
                aria-label={t('signOut')}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-text-secondary transition-colors hover:bg-background-tertiary hover:text-red-300"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                href="/auth/login"
                className="inline-flex items-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold text-text-primary transition-colors hover:bg-background-tertiary lg:px-3 lg:text-sm"
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                {t('signIn')}
              </Link>
              <Link
                href="/auth/signup"
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-accent px-2 py-2 text-xs font-semibold text-white transition-colors hover:bg-accent-hover lg:px-3 lg:text-sm"
              >
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                {t('register')}
              </Link>
            </div>
          )}
          {signOutError && <p role="alert" className="max-w-36 text-xs text-red-300">{signOutError}</p>}
        </div>

        {user && (
          <div className="ms-auto md:hidden">
            <NotificationCenter />
          </div>
        )}
        <button
          ref={mobileMenuButtonRef}
          type="button"
          aria-label={mobileMenuOpen ? t('navigationCloseMenu') : t('navigationMenu')}
          aria-expanded={mobileMenuOpen}
          aria-controls="mobile-navigation-panel"
          onClick={() => setMobileMenuOpen((open) => !open)}
          className={cn('arena-icon-button md:hidden', user ? '' : 'ms-auto')}
        >
          {mobileMenuOpen
            ? <X className="h-5 w-5" aria-hidden="true" />
            : <Menu className="h-5 w-5" aria-hidden="true" />}
        </button>
      </div>

      <div
        id="mobile-navigation-panel"
        hidden={!mobileMenuOpen}
        className="border-t border-text-secondary/10 bg-background-secondary/95 md:hidden"
      >
        <div className="mx-auto max-w-[1600px] space-y-4 px-4 py-4 sm:px-6">
          <nav aria-label={t('navigationPrimary')} className="grid grid-cols-2 gap-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setMobileMenuOpen(false)}
                  className={cn(
                    'flex min-h-11 min-w-0 items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors',
                    active
                      ? 'bg-accent/15 text-accent-light ring-1 ring-inset ring-accent/25'
                      : 'text-text-secondary hover:bg-background-tertiary hover:text-text-primary',
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.name}</span>
                </Link>
              );
            })}
          </nav>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-text-secondary/10 pt-4">
            {languageSelect('mobile-language', true)}
            {user ? (
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={profileHref}
                  onClick={() => setMobileMenuOpen(false)}
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-text-primary hover:bg-background-tertiary"
                >
                  <UserRound className="h-4 w-4 text-accent-light" aria-hidden="true" />
                  {username || t('profile')}
                </Link>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="arena-button-secondary min-h-11 px-3 py-2 text-xs"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  {t('signOut')}
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <Link
                  href="/auth/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-text-primary hover:bg-background-tertiary"
                >
                  <LogIn className="h-4 w-4" aria-hidden="true" />
                  {t('signIn')}
                </Link>
                <Link
                  href="/auth/signup"
                  onClick={() => setMobileMenuOpen(false)}
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-white hover:bg-accent-hover"
                >
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                  {t('register')}
                </Link>
              </div>
            )}
          </div>
          {signOutError && <p role="alert" className="text-sm text-red-300">{signOutError}</p>}
        </div>
      </div>
    </header>
  );
}
