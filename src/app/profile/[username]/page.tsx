'use client';

import { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import { useParams } from 'next/navigation';
import {
  Activity,
  CalendarDays,
  CircleAlert,
  History,
  LoaderCircle,
  Monitor,
  Save,
  Settings,
  Swords,
  Target,
  Trophy,
  UserRound,
  Volume2,
  X,
} from 'lucide-react';
import { useI18n } from '@/lib/i18n/context';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase/client';

interface ProfileData {
  id: string;
  username: string;
  fullName: string;
  avatarUrl: string | null;
  rating: number;
  gamesPlayed: number;
  wins: number;
  losses: number;
  draws: number;
  joinDate: string;
  preferences: ProfilePreferences;
}

interface ProfilePreferences {
  boardTheme?: string;
  pieceTheme?: string;
  soundEnabled?: boolean;
  timeControl?: string;
}

interface RecentGame {
  id: string;
  whitePlayerId: string;
  blackPlayerId: string | null;
  result: string;
  startedAt: string;
  endedAt: string | null;
  pgn: string | null;
}

export default function ProfilePage() {
  const usernameParam = useParams().username;
  const username = Array.isArray(usernameParam) ? usernameParam[0] : usernameParam;
  const { user, loading } = useAuth();
  const { t } = useI18n();
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [recentGames, setRecentGames] = useState<RecentGame[]>([]);
  const [activeTab, setActiveTab] = useState('profile');
  const [error, setError] = useState<string | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);

  const loadProfile = useCallback(async () => {
    if (loading) return;
    if (!username) {
      setProfileLoading(false);
      return;
    }

    setProfileLoading(true);
    setProfile(null);
    setRecentGames([]);
    setError(null);
    try {
      if (!supabase) {
        throw new Error('Supabase is not configured.');
      }

      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('id, username, full_name, avatar_url, rating, games_played, wins, losses, draws, join_date')
        .eq('username', username)
        .single();

      if (profileError) throw profileError;

      let preferences: ProfilePreferences = {};
      if (user?.id === profile.id) {
        const { data: preferencesRow, error: preferencesError } = await supabase
          .from('user_preferences')
          .select('preferences')
          .eq('user_id', profile.id)
          .maybeSingle();
        if (preferencesError) throw preferencesError;
        if (preferencesRow?.preferences && typeof preferencesRow.preferences === 'object') {
          preferences = preferencesRow.preferences as ProfilePreferences;
        }
      }

      setProfile({
        id: profile.id,
        username: profile.username,
        fullName: profile.full_name || '',
        avatarUrl: profile.avatar_url,
        rating: profile.rating ?? 200,
        gamesPlayed: profile.games_played || 0,
        wins: profile.wins || 0,
        losses: profile.losses || 0,
        draws: profile.draws || 0,
        joinDate: profile.join_date ? new Date(profile.join_date).toLocaleDateString() : '',
        preferences,
      });

      // Fetch recent games
      const { data: games, error: gamesError } = await supabase
        .from('games')
        .select('id, white_player_id, black_player_id, result, started_at, ended_at, pgn')
        .or(`white_player_id.eq.${profile.id},black_player_id.eq.${profile.id}`)
        .order('started_at', { ascending: false })
        .limit(5);

      if (gamesError) throw gamesError;
      if (games) {
        const parsedGames = games.map((g) => ({
          id: g.id,
          whitePlayerId: g.white_player_id,
          blackPlayerId: g.black_player_id,
          result: g.result,
          startedAt: g.started_at,
          endedAt: g.ended_at,
          pgn: g.pgn,
        }));
        setRecentGames(parsedGames);
      }
    } catch (err) {
      console.error('Failed to load profile:', err);
      setError(err instanceof Error ? err.message : 'Failed to load profile.');
    } finally {
      setProfileLoading(false);
    }
  }, [loading, user, username]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  if (loading || profileLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div role="status" className="flex items-center gap-3 text-center text-text-secondary">
          <LoaderCircle className="h-5 w-5 animate-spin" aria-hidden="true" />
          <h2 className="text-xl font-bold text-text-primary">{t('loadingProfile')}</h2>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center p-8">
          <h1 className="mb-4 flex items-center justify-center gap-2 text-2xl font-bold text-text-primary">
            <CircleAlert className="h-5 w-5 text-accent-light" aria-hidden="true" />
            {t('profileNotFound')}
          </h1>
          <p role={error ? 'alert' : undefined} className={error ? 'text-red-300' : 'text-text-secondary'}>
            {error || t('profileUnavailable')}
          </p>
        </div>
      </div>
    );
  }

  const isOwnProfile = user?.id === profile.id;

  const handleUpdatePreferences = async (newPrefs: ProfilePreferences) => {
    if (!isOwnProfile) {
      throw new Error('You can only change your own preferences.');
    }
    if (!supabase) {
      throw new Error('Supabase is not configured.');
    }

    const { error: updateError } = await supabase
      .from('user_preferences')
      .upsert(
        { user_id: profile.id, preferences: newPrefs, updated_at: new Date().toISOString() },
        { onConflict: 'user_id' }
      );
    if (updateError) {
      throw new Error(updateError.message);
    }

    setProfile({ ...profile, preferences: newPrefs });
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-7xl mx-auto p-4">
        {error && (
          <div role="alert" className="mb-4 flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-red-300">
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {/* Header */}
        <div className="mb-6 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-center space-x-3">
            {profile.avatarUrl ? (
              <Image
                src={profile.avatarUrl}
                alt={profile.username}
                width={40}
                height={40}
                unoptimized
                className="w-10 h-10 rounded-full object-cover border-2 border-accent"
              />
            ) : (
              <div className="w-10 h-10 rounded-full bg-accent text-white font-bold text-lg flex items-center justify-center">
                {profile.username.charAt(0).toUpperCase()}
              </div>
            )}
            <div>
              <h1 className="flex items-center gap-2 text-2xl font-bold text-text-primary">
                <UserRound className="h-5 w-5 text-accent-light" aria-hidden="true" />
                {profile.fullName || profile.username}
              </h1>
              <p className="mt-1 flex items-center gap-1.5 text-sm text-text-secondary">
                <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                {profile.joinDate}
              </p>
            </div>
          </div>

          {/* Rating and Actions */}
          <div className="flex items-center gap-3 rounded-xl border border-accent/20 bg-background-secondary px-4 py-2">
            <Target className="h-5 w-5 text-accent-light" aria-hidden="true" />
            <div className="text-3xl font-bold text-accent md:text-4xl">{profile.rating}</div>
            <div className={`rounded-full px-3 py-1 text-sm ${
              user?.user_metadata?.username === profile.username ? 'bg-accent/20 text-accent' :
              'bg-text-secondary/20 text-text-secondary'
            }`}>
              {t('rating')}
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="mb-6 grid grid-cols-1 gap-2 sm:grid-cols-3">
          <button
            onClick={() => setActiveTab('profile')}
            className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 ${
              activeTab === 'profile' ? 'bg-accent text-white' :
              'text-text-primary hover:text-accent hover:bg-accent/10 transition-colors'
            }`}
          >
            <UserRound className="h-4 w-4" aria-hidden="true" />
            {t('profile')}
          </button>
          <button
            onClick={() => setActiveTab('games')}
            className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 ${
              activeTab === 'games' ? 'bg-accent text-white' :
              'text-text-primary hover:text-accent hover:bg-accent/10 transition-colors'
            }`}
          >
            <History className="h-4 w-4" aria-hidden="true" />
            {t('games')}
          </button>
          {isOwnProfile && (
            <button
              onClick={() => setActiveTab('preferences')}
              className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 ${
                activeTab === 'preferences' ? 'bg-accent text-white' :
                'text-text-primary hover:text-accent hover:bg-accent/10 transition-colors'
              }`}
            >
              <Settings className="h-4 w-4" aria-hidden="true" />
              {t('preferences')}
            </button>
          )}
        </div>

        {/* Profile Content */}
        {activeTab === 'games' && recentGames.length > 0 ? (
          <RecentGames section={recentGames} />
        ) : (
          <div className="arena-card p-5 sm:p-6">
            <div className="grid grid-cols-2 gap-4 mb-6">
              <div className="rounded-xl bg-background-tertiary/70 p-4">
                <h3 className="mb-1 flex items-center gap-2 text-sm font-medium text-text-secondary">
                  <Swords className="h-4 w-4 text-accent-light" aria-hidden="true" />
                  {t('gamesPlayed')}
                </h3>
                <p className="text-3xl font-bold text-accent">{profile.gamesPlayed}</p>
              </div>
              <div className="rounded-xl bg-background-tertiary/70 p-4">
                <h3 className="mb-1 flex items-center gap-2 text-sm font-medium text-text-secondary">
                  <Activity className="h-4 w-4 text-accent-light" aria-hidden="true" />
                  {t('winRate')}
                </h3>
                <p className="text-3xl font-bold text-green-400">
                  {(profile.wins / Math.max(1, profile.gamesPlayed) * 100).toFixed(1)}%
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl bg-background-tertiary/70 p-4">
                <h3 className="mb-1 flex items-center gap-2 text-sm font-medium text-text-secondary">
                  <Trophy className="h-4 w-4 text-green-400" aria-hidden="true" />
                  {t('wins')}
                </h3>
                <p className="text-xl text-green-400">{profile.wins}</p>
              </div>
              <div className="rounded-xl bg-background-tertiary/70 p-4">
                <h3 className="mb-1 flex items-center gap-2 text-sm font-medium text-text-secondary">
                  <Swords className="h-4 w-4 text-red-400" aria-hidden="true" />
                  {t('losses')}
                </h3>
                <p className="text-xl text-red-400">{profile.losses}</p>
              </div>
              <div className="rounded-xl bg-background-tertiary/70 p-4">
                <h3 className="mb-1 flex items-center gap-2 text-sm font-medium text-text-secondary">
                  <Activity className="h-4 w-4 text-yellow-400" aria-hidden="true" />
                  {t('draws')}
                </h3>
                <p className="text-xl text-yellow-400">{profile.draws}</p>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'preferences' && isOwnProfile && (
          <PreferencesModal
            profile={profile}
            onUpdate={handleUpdatePreferences}
            onClose={() => setActiveTab('profile')}
          />
        )}
      </div>
    </div>
  );
}

function RecentGames({ section }: { section: RecentGame[] }) {
  const { t } = useI18n();

  return (
    <div className="space-y-3">
      {section.map((game, index) => (
        <div
          key={index}
          className="flex items-center justify-between gap-3 rounded-xl border border-text-secondary/10 bg-background-tertiary p-3 transition-colors hover:border-accent/30 hover:bg-accent/5"
        >
          <div className="flex min-w-0 items-center gap-2">
            <Swords className="h-4 w-4 shrink-0 text-accent-light" aria-hidden="true" />
            {game.result ? (
              <span className={`text-sm font-medium ${
                game.result.includes('white_wins') ? 'text-green-400' :
                game.result.includes('black_wins') ? 'text-red-400' :
                'text-yellow-400'
              }`}>
                {game.result.replace('_', ' ')}
              </span>
            ) : (
              <span className="text-sm text-text-secondary">{t('inProgress')}</span>
            )}
            <span className="shrink-0 text-xs text-text-secondary">
              {new Date(game.startedAt).toLocaleDateString()}
            </span>
          </div>
          <span className="text-xs text-text-secondary">
            {game.endedAt ? new Date(game.endedAt).toLocaleDateString() : t('ongoing')}
          </span>
        </div>
      ))}
    </div>
  );
}

function PreferencesModal({ profile, onUpdate, onClose }: {
  profile: ProfileData;
  onUpdate: (newPrefs: ProfilePreferences) => Promise<void>;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [preferences, setPreferences] = useState<ProfilePreferences>(profile.preferences);
  const [error, setError] = useState('');

  const handleSave = async () => {
    try {
      setError('');
      await onUpdate(preferences);
      onClose();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : t('failedSavePreferences'));
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div role="dialog" aria-modal="true" aria-labelledby="profile-preferences-title" className="arena-card w-full max-w-md p-6 sm:p-8">
        <div className="flex justify-between items-center mb-6">
          <h2 id="profile-preferences-title" className="flex items-center gap-2 text-2xl font-bold text-text-primary">
            <Settings className="h-5 w-5 text-accent-light" aria-hidden="true" />
            {t('preferences')}
          </h2>
          <button type="button" onClick={onClose} aria-label={t('closePreferences')} className="arena-icon-button">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={(e) => {
          e.preventDefault();
          void handleSave();
        }}>
          {error && <p role="alert" className="mb-4 text-sm text-red-300">{error}</p>}
          <div className="grid grid-cols-2 gap-4 mb-4">
            <div>
              <label className="block text-sm font-medium text-text-secondary mb-1">
                {t('boardTheme')}
              </label>
              <select
                value={preferences.boardTheme || 'dark'}
                onChange={(e) => setPreferences({
                  ...preferences,
                  boardTheme: e.target.value,
                })}
                className="arena-field"
              >
                <option value="dark">{t('darkTheme')}</option>
                <option value="light">{t('lightTheme')}</option>
                <option value="wood">{t('woodTheme')}</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-text-secondary mb-1">
                {t('pieceTheme')}
              </label>
              <select
                value={preferences.pieceTheme || 'standard'}
                onChange={(e) => setPreferences({
                  ...preferences,
                  pieceTheme: e.target.value,
                })}
                className="arena-field"
              >
                <option value="standard">{t('standardTheme')}</option>
                <option value="merida">{t('meridaTheme')}</option>
                <option value="cps">CPS</option>
              </select>
            </div>
          </div>

          <div className="mb-4">
            <label className="block text-sm font-medium text-text-secondary mb-1">
              <span className="inline-flex items-center gap-2">
                <Volume2 className="h-4 w-4 text-accent-light" aria-hidden="true" />
                {t('sound')}
              </span>
            </label>
            <select
              value={String(preferences.soundEnabled !== false)}
              onChange={(e) => setPreferences({
                ...preferences,
                soundEnabled: e.target.value !== 'false',
              })}
              className="arena-field"
            >
              <option value="true">{t('enabled')}</option>
              <option value="false">{t('disabled')}</option>
            </select>
          </div>

          <div className="mb-4">
            <label className="block text-sm font-medium text-text-secondary mb-1">
              <span className="inline-flex items-center gap-2">
                <Monitor className="h-4 w-4 text-accent-light" aria-hidden="true" />
                {t('timeControl')}
              </span>
            </label>
            <select
              value={preferences.timeControl || '3+2'}
              onChange={(e) => setPreferences({
                ...preferences,
                timeControl: e.target.value,
              })}
              className="arena-field"
            >
              <option value="1+0">1+0 Bullet</option>
              <option value="3+2">3+2 Blitz</option>
              <option value="5+0">5+0 Blitz</option>
              <option value="10+0">10+0 Rapid</option>
              <option value="15+10">15+10</option>
            </select>
          </div>

          <button
            type="submit"
            className="arena-button-primary w-full"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            {t('savePreferences')}
          </button>
        </form>
      </div>
    </div>
  );
}