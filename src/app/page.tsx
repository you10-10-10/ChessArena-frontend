'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth';
import Link from 'next/link';
import { Award, ArrowRight, BookOpen, ChessKing, ChessPawn, Trophy, type LucideIcon } from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { useI18n } from '@/lib/i18n/context';

interface LeaderboardPreview {
  username: string;
  rating: number;
}

export default function HomePage() {
  const { user } = useAuth();
  const { t } = useI18n();
  const [topPlayers, setTopPlayers] = useState<LeaderboardPreview[]>([]);
  const [leaderboardState, setLeaderboardState] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    let active = true;

    async function loadLeaderboard() {
      if (!supabase) {
        setLeaderboardState('error');
        return;
      }

      try {
        // Try leaderboard table first, then fall back to profiles
        const { data: leaderboardData, error } = await supabase
          .from('leaderboard')
          .select('username, rating')
          .order('rating', { ascending: false })
          .limit(4);

        let data = leaderboardData;

        // If leaderboard is empty or has no data, fall back to profiles
        if (!data || data.length === 0) {
          const { data: profileData, error: profileError } = await supabase
            .from('profiles')
            .select('username, rating')
            .order('rating', { ascending: false })
            .limit(4);

          if (profileError) throw profileError;
          data = profileData;
        }

        if (!active) return;
        if (error) throw error;

        setTopPlayers(data ?? []);
        setLeaderboardState('ready');
      } catch (error) {
        if (!active) return;
        console.error('Unable to load leaderboard preview:', error);
        setLeaderboardState('error');
      }
    }

    void loadLeaderboard();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-8 md:space-y-10">
      {/* Welcome Hero Dashboard Header */}
      <section className="surface-card relative isolate overflow-hidden rounded-[2rem] p-6 md:p-10">
        <div aria-hidden="true" className="absolute -end-24 -top-32 -z-10 h-96 w-96 rounded-full bg-accent/10 blur-3xl" />
        <p className="mb-8 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-accent-light">
          <span className="h-px w-8 bg-accent" />
          {t('homeEyebrow')}
        </p>
        <div className="relative z-10 flex flex-col items-start justify-between gap-7 md:flex-row md:items-center">
          <div className="flex items-center gap-4">
            <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-accent text-2xl font-bold text-white shadow-glow-accent md:h-16 md:w-16">
              {user
                ? String(user.user_metadata.username || user.email || 'P').charAt(0).toUpperCase()
                : <ChessKing className="h-7 w-7" aria-hidden="true" />}
            </div>
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-text-primary md:text-4xl">
                {user ? <>{t('welcomeBack')}, <span className="text-accent-light">{user.user_metadata.username || user.email?.split('@')[0] || 'Player'}</span></> : <>{t('welcomeTo')} <span className="text-accent-light">ChessArena</span></>}
              </h1>
              <p className="mt-2 flex items-center gap-2 text-sm text-text-secondary">
                {t('playChessDesc')}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link
              href="/play"
              className="inline-flex items-center gap-2 rounded-xl bg-accent px-5 py-3 font-semibold text-white shadow-lg shadow-black/20 transition-all hover:-translate-y-0.5 hover:bg-accent-hover"
            >
              <ChessPawn className="h-5 w-5" aria-hidden="true" />
              <span>{t('playChess')}</span>
            </Link>
            <Link
              href="/tournaments"
              className="inline-flex items-center gap-2 rounded-xl border border-text-secondary/15 bg-background-tertiary px-5 py-3 font-semibold text-text-primary transition-colors hover:border-accent/40 hover:bg-background-secondary"
            >
              <Trophy className="h-5 w-5 text-yellow-300" aria-hidden="true" />
              <span>{t('tournaments')}</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Quick Access Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <QuickCard
          title={t('playOnline')}
          description={t('matchmakingBotsDesc')}
          icon={ChessPawn}
          href="/play"
          badge={t('onlineQuickMatch')}
        />
        <QuickCard
          title={t('chessAcademy')}
          description={t('interactiveLessonsHomeDesc')}
          icon={BookOpen}
          href="/learn"
          badge={t('learn')}
        />
      </div>

      {/* Daily Challenge & Recent Activity Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="surface-card flex flex-col justify-between rounded-[1.75rem] p-6 md:col-span-2 md:p-8">
          <div>
            <div className="flex justify-between items-center mb-4">
              <span className="rounded-full border border-accent/25 bg-accent/10 px-3 py-1 text-xs font-semibold text-accent-light">
                {t('dailyChallenge')}
              </span>
            </div>
            <h2 className="mb-2 text-2xl font-semibold tracking-tight text-text-primary md:text-3xl">{t('chessPuzzles')}</h2>
            <p className="mb-6 max-w-2xl text-sm leading-6 text-text-secondary">
              {t('chessPuzzlesDesc')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/puzzles"
              className="inline-flex items-center gap-2 rounded-xl bg-accent px-5 py-3 font-semibold text-white transition-colors hover:bg-accent-hover"
            >
              <span>{t('puzzles')}</span>
              <ArrowRight className="h-4 w-4 rtl:rotate-180" />
            </Link>
            <Link
              href="/learn"
              className="rounded-xl border border-text-secondary/15 bg-background-tertiary px-5 py-3 font-medium text-text-primary transition-colors hover:border-accent/40 hover:bg-background-secondary"
            >
              {t('chessAcademy')}
            </Link>
          </div>
        </div>

        {/* Live Leaderboard Preview */}
        <div className="surface-card rounded-[1.75rem] p-6">
          <div className="flex justify-between items-center mb-4">
            <h3 className="font-bold text-text-primary flex items-center gap-2">
              <Award className="h-5 w-5 text-accent-light" />
              {t('topPlayers')}
            </h3>
            <Link href="/leaderboard" className="text-xs font-semibold text-accent-light hover:underline">{t('viewAll')}</Link>
          </div>
          <div className="space-y-3">
            {leaderboardState === 'loading' && (
              <p className="text-sm text-text-secondary">{t('rankingsLoading')}</p>
            )}
            {leaderboardState === 'error' && (
              <p className="text-sm text-text-secondary">{t('rankingsUnavailable')}</p>
            )}
            {leaderboardState === 'ready' && topPlayers.length === 0 && (
              <div className="flex flex-col items-center justify-center py-6 text-center">
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-accent/10">
                  <Award className="h-6 w-6 text-accent-light" />
                </div>
                <p className="text-sm text-text-secondary mb-3">{t('noRankedPlayers')}</p>
                <Link
                  href="/play"
                  className="text-xs font-semibold text-accent-light hover:underline"
                >
                  {t('playToRank')} →
                </Link>
              </div>
            )}
            {topPlayers.map((player, index) => (
              <div key={player.username} className="flex items-center justify-between p-3 rounded-xl bg-background-tertiary border border-text-secondary/10">
                <div className="flex items-center space-x-3">
                  <span className="w-6 text-center font-bold text-sm text-text-secondary">#{index + 1}</span>
                  <span className="font-medium text-text-primary text-sm">{player.username}</span>
                </div>
                <span className="font-mono font-bold text-accent text-sm">{player.rating}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function QuickCard({ title, description, icon: Icon, href, badge }: {
  title: string;
  description: string;
  icon: LucideIcon;
  href: string;
  badge: string;
}) {
  const { t } = useI18n();

  return (
    <Link
      href={href}
      className="surface-card group flex flex-col justify-between rounded-2xl p-5 transition-all duration-300 hover:-translate-y-0.5 hover:border-accent/40 sm:p-6"
    >
      <div>
        <div className="flex items-center justify-between mb-4">
          <div className="w-12 h-12 rounded-xl bg-accent/10 flex items-center justify-center group-hover:bg-accent/20 transition-colors">
            <Icon className="h-6 w-6 text-accent-light" />
          </div>
          <span className="text-xs text-text-secondary bg-background-tertiary px-2.5 py-1 rounded-full border border-text-secondary/10">
            {badge}
          </span>
        </div>
        <h3 className="text-lg font-bold text-text-primary mb-1 group-hover:text-accent transition-colors">{title}</h3>
        <p className="text-text-secondary text-sm">{description}</p>
      </div>
      <div className="mt-6 flex items-center text-accent text-sm font-semibold transition-transform group-hover:translate-x-1 rtl:group-hover:-translate-x-1">
        <span>{t('getStarted')}</span>
        <ArrowRight className="ms-1.5 h-4 w-4 rtl:rotate-180" />
      </div>
    </Link>
  );
}
