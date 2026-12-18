'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n/context';
import { supabase } from '@/lib/supabase/client';
import { Search, UserPlus, Clock, X, Check, AlertCircle, Sparkles, Copy, Link2, ChevronDown } from 'lucide-react';

interface PlayerProfile {
  id: string;
  username: string;
  full_name: string | null;
  avatar_url: string | null;
  rating: number;
}

interface GameInvitation {
  id: string;
  sender_id: string;
  receiver_id: string;
  game_mode: string;
  time_control: string;
  selected_color: string;
  status: 'pending' | 'accepted' | 'declined' | 'cancelled' | 'expired';
  game_id: string | null;
  expires_at: string;
  created_at: string;
  sender?: PlayerProfile;
  receiver?: PlayerProfile;
}

const TIME_CONTROLS = ['1+0', '3+0', '3+2', '5+0', '10+0', '10+5', '15+10'];

function getInvitationExpiry(expiresAt: string, now: number) {
  const expiryTime = Date.parse(expiresAt);
  if (!Number.isFinite(expiryTime)) return null;

  const remainingSeconds = Math.ceil((expiryTime - now) / 1000);
  if (remainingSeconds <= 0) return { expired: true, countdown: null };

  const minutes = Math.floor(remainingSeconds / 60);
  const seconds = String(remainingSeconds % 60).padStart(2, '0');
  return { expired: false, countdown: `${minutes}:${seconds}` };
}

function formatInvitationDate(value: string, language: string) {
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return null;

  return new Intl.DateTimeFormat(language, {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(timestamp);
}

export default function PlayAFriendModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const { user } = useAuth();
  const { language, t } = useI18n();
  const router = useRouter();

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<PlayerProfile[]>([]);
  const [searching, setSearching] = useState(false);
  const [selectedPlayer, setSelectedPlayer] = useState<PlayerProfile | null>(null);

  const [timeControl, setTimeControl] = useState('3+2');
  const [gameMode, setGameMode] = useState('standard');
  const [selectedColor, setSelectedColor] = useState('random');

  const [sentInvitations, setSentInvitations] = useState<GameInvitation[]>([]);
  const [sentInvitationsOpen, setSentInvitationsOpen] = useState(false);
  const [receivedInvitations, setReceivedInvitations] = useState<GameInvitation[]>([]);
  const [loadingInvites, setLoadingInvites] = useState(false);
  const [invitationLoadError, setInvitationLoadError] = useState<string | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [challengeUrl, setChallengeUrl] = useState<string | null>(null);
  const [challengeRecipient, setChallengeRecipient] = useState('');
  const [now, setNow] = useState(() => Date.now());

  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const invitationRequestRef = useRef(0);
  const hasLoadedInvitationsRef = useRef(false);
  const sentInvitationsToggleRef = useRef<HTMLButtonElement>(null);

  const fetchInvitations = useCallback(async () => {
    if (!user) return;
    const requestId = ++invitationRequestRef.current;
    if (!hasLoadedInvitationsRef.current) setLoadingInvites(true);

    try {
      const response = await fetch('/api/invitations', { cache: 'no-store' });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error || `Invitation request failed (${response.status}).`);
      }

      if (!Array.isArray(payload.sent) || !Array.isArray(payload.received)) {
        throw new Error('Invitation service returned an invalid response.');
      }

      if (requestId === invitationRequestRef.current) {
        setSentInvitations(payload.sent);
        setReceivedInvitations(payload.received);
        setInvitationLoadError(null);
      }
    } catch (err) {
      if (requestId === invitationRequestRef.current) {
        console.error('Failed to load invitations:', err);
        setInvitationLoadError(t('invitationLoadFailed'));
      }
    } finally {
      if (requestId === invitationRequestRef.current) {
        hasLoadedInvitationsRef.current = true;
        setLoadingInvites(false);
      }
    }
  }, [t, user]);

  useEffect(() => {
    if (!isOpen || !user) return;
    void fetchInvitations();
    const interval = setInterval(() => void fetchInvitations(), 5000);
    const realtimeClient = supabase;
    if (!realtimeClient) {
      return () => clearInterval(interval);
    }

    const channel = realtimeClient
      .channel(`game-invitations:${user.id}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'game_invitations',
        filter: `receiver_id=eq.${user.id}`,
      }, () => void fetchInvitations())
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'game_invitations',
        filter: `sender_id=eq.${user.id}`,
      }, () => void fetchInvitations())
      .subscribe((status) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.error('Invitation realtime subscription failed:', { userId: user.id, status });
        }
      });

    return () => {
      clearInterval(interval);
      void realtimeClient.removeChannel(channel);
    };
  }, [fetchInvitations, isOpen, user]);

  const hasPendingInvitations = receivedInvitations.some((invitation) => invitation.status === 'pending')
    || sentInvitations.some((invitation) => invitation.status === 'pending');

  useEffect(() => {
    if (!isOpen || !hasPendingInvitations) return;
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [hasPendingInvitations, isOpen]);

  useEffect(() => {
    if (!isOpen) setSentInvitationsOpen(false);
  }, [isOpen]);

  useEffect(() => {
    if (!sentInvitationsOpen) return;

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSentInvitationsOpen(false);
        sentInvitationsToggleRef.current?.focus();
      }
    };

    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [sentInvitationsOpen]);

  useEffect(() => {
    if (!searchQuery || searchQuery.trim().length < 2) {
      setSearchResults([]);
      setSearching(false);
      setSearchError(null);
      return;
    }

    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);

    const controller = new AbortController();
    setSearching(true);
    setSearchError(null);
    setSearchResults([]);
    searchTimerRef.current = setTimeout(async () => {
      try {
        const response = await fetch(
          `/api/players/search?q=${encodeURIComponent(searchQuery.trim())}`,
          { signal: controller.signal },
        );
        const payload = await response.json();
        if (!response.ok) {
          throw new Error(payload.error || `Player search failed (${response.status}).`);
        }
        if (!Array.isArray(payload.players)) {
          throw new Error('Player search returned an invalid response.');
        }
        if (!controller.signal.aborted) setSearchResults(payload.players);
      } catch (err) {
        if (!controller.signal.aborted) {
          console.error('Player search failed:', err);
          setSearchResults([]);
          setSearchError(t('playerSearchFailed'));
        }
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 350);

    return () => {
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
      controller.abort();
    };
  }, [searchQuery, t]);

  const handleSendInvite = async (player: PlayerProfile) => {
    setSubmitting(true);
    setError(null);
    setSuccessMessage(null);
    try {
      const response = await fetch('/api/invitations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipientUsername: player.username,
          gameMode,
          timeControl,
          selectedColor,
        }),
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error || 'Failed to send game invitation.');
      }
      setSuccessMessage(`Invitation sent to @${player.username}! Waiting for response...`);
      setSelectedPlayer(null);
      await fetchInvitations();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send invitation.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateChallengeLink = async () => {
    setSubmitting(true);
    setError(null);
    setSuccessMessage(null);
    setChallengeUrl(null);
    try {
      const response = await fetch('/api/challenges', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          timeControl,
          selectedColor,
          recipientUsername: challengeRecipient.trim() || null,
        }),
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error || 'Failed to create a challenge link.');
      }
      if (typeof payload.challengeId !== 'string') {
        throw new Error('The challenge service returned an invalid link.');
      }

      const url = `${window.location.origin}/play/challenge/${encodeURIComponent(payload.challengeId)}`;
      setChallengeUrl(url);
      setSuccessMessage(challengeRecipient.trim()
        ? `Challenge link created for @${challengeRecipient.trim()}. Only that account can accept it.`
        : 'Open challenge link created. The first signed-in player to accept will join your game.');
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'Failed to create a challenge link.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyChallengeLink = async () => {
    if (!challengeUrl) return;
    try {
      await navigator.clipboard.writeText(challengeUrl);
      setSuccessMessage('Challenge link copied. Send it to your friend.');
      setError(null);
    } catch {
      setError('Could not copy the link automatically. Select the link below and copy it.');
    }
  };

  const handleRespond = async (invitationId: string, action: 'accept' | 'decline' | 'cancel') => {
    setSubmitting(true);
    setError(null);
    try {
      const response = await fetch('/api/invitations', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ invitationId, action }),
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error || 'Failed to process invitation action.');
      }
      if (action === 'accept') {
        if (typeof payload.gameId !== 'string' || !payload.gameId.trim()) {
          throw new Error('Invitation was accepted, but no game link was returned. Refresh your invitations and try again.');
        }
        onClose();
        router.push(`/game/${encodeURIComponent(payload.gameId)}`);
        return;
      }
      await fetchInvitations();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process action.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-black/75 p-3 backdrop-blur-sm sm:p-4">
      <div
        className="relative flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-text-secondary/20 bg-background-secondary p-4 text-text-primary shadow-2xl sm:p-6 md:p-8"
        role="dialog"
        aria-modal="true"
        aria-labelledby="play-friend-modal-title"
      >

        {/* Header */}
        <div className="mb-5 flex shrink-0 items-center justify-between gap-3 border-b border-text-secondary/15 pb-4 sm:mb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-accent/20 flex items-center justify-center text-accent">
              <UserPlus className="w-5 h-5" />
            </div>
            <div>
              <h2 id="play-friend-modal-title" className="text-xl font-bold">Play a Friend</h2>
              <p className="text-xs text-text-secondary">Invite by username or share a challenge link.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Play a Friend"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-background-tertiary text-text-secondary transition-colors hover:bg-background hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto pe-1">
        {error && (
          <div className="mb-4 p-3.5 bg-red-500/20 border border-red-500/40 rounded-xl text-red-300 text-sm flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {successMessage && (
          <div className="mb-4 p-3.5 bg-green-500/20 border border-green-500/40 rounded-xl text-green-300 text-sm flex items-center gap-2.5">
            <Check className="w-4 h-4 shrink-0" />
            <span>{successMessage}</span>
          </div>
        )}

        {loadingInvites && (
          <p className="mb-4 text-center text-sm text-text-secondary" role="status">
            {t('loadingInvitations')}
          </p>
        )}

        {invitationLoadError && (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300" role="alert">
            <span className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {invitationLoadError}
            </span>
            <button
              type="button"
              onClick={() => {
                setLoadingInvites(true);
                void fetchInvitations();
              }}
              className="shrink-0 rounded-lg border border-red-300/30 px-3 py-1.5 text-xs font-semibold hover:bg-red-500/15"
            >
              {t('retry')}
            </button>
          </div>
        )}

        {/* Received Pending Invitations Alert */}
        {receivedInvitations.length > 0 && (
          <div className="mb-6 p-4 rounded-2xl bg-accent/15 border border-accent/40 space-y-3">
            <h3 className="text-sm font-bold text-accent flex items-center gap-2">
              <Sparkles className="w-4 h-4" />
              Incoming Game Invitations ({receivedInvitations.length})
            </h3>
            {receivedInvitations.map((inv) => {
              const expiry = getInvitationExpiry(inv.expires_at, now);
              const createdAt = formatInvitationDate(inv.created_at, language);
              return (
                <div key={inv.id} className="flex items-center justify-between gap-3 bg-background p-3 rounded-xl border border-text-secondary/10">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="w-9 h-9 shrink-0 rounded-full bg-accent text-white font-bold flex items-center justify-center text-sm shadow-md">
                      {inv.sender?.username?.charAt(0).toUpperCase() || 'P'}
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-sm">@{inv.sender?.username || 'Player'}</p>
                      <p className="text-xs text-text-secondary">
                        {inv.time_control} · {t('boardRating')}: {inv.sender?.rating || 1200}
                      </p>
                      {createdAt && (
                        <p className="text-xs text-text-secondary">
                          {t('invitationCreatedAt')}: {createdAt}
                        </p>
                      )}
                      {expiry && (
                        <p className={`text-xs ${expiry.expired ? 'text-red-300' : 'text-accent'}`}>
                          {expiry.expired
                            ? t('invitationExpired')
                            : `${t('invitationExpiresIn')} ${expiry.countdown}`}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      onClick={() => void handleRespond(inv.id, 'accept')}
                      disabled={submitting || Boolean(expiry?.expired)}
                      className="px-4 py-2 bg-accent hover:bg-accent-hover text-white text-xs font-bold rounded-lg shadow-md transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Accept
                    </button>
                    <button
                      onClick={() => void handleRespond(inv.id, 'decline')}
                      disabled={submitting || Boolean(expiry?.expired)}
                      className="px-3 py-2 bg-background-tertiary hover:bg-background text-text-secondary hover:text-text-primary text-xs font-semibold rounded-lg border border-text-secondary/20 transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Decline
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <section className="mb-6 rounded-2xl border border-accent/25 bg-accent/5 p-4">
          <div className="mb-3 flex items-center gap-2">
            <Link2 className="h-4 w-4 text-accent" />
            <h3 className="text-sm font-bold text-text-primary">Create a shareable challenge link</h3>
          </div>
          <p className="mb-4 text-xs text-text-secondary">
            Target a registered username so only your friend can accept, or leave it blank to let the first player take the game.
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="space-y-1.5 text-xs font-semibold text-text-secondary">
              Friend username (optional)
              <input
                type="text"
                value={challengeRecipient}
                onChange={(event) => setChallengeRecipient(event.target.value)}
                maxLength={64}
                placeholder="e.g. alex"
                className="block w-full rounded-xl border border-text-secondary/25 bg-background-tertiary px-3 py-2.5 text-sm font-medium text-text-primary focus:border-accent focus:outline-none"
              />
            </label>
            <label className="space-y-1.5 text-xs font-semibold text-text-secondary">
              Time control
              <select
                value={timeControl}
                onChange={(event) => setTimeControl(event.target.value)}
                className="block w-full rounded-xl border border-text-secondary/25 bg-background-tertiary px-3 py-2.5 text-sm font-medium text-text-primary focus:border-accent focus:outline-none"
              >
                {TIME_CONTROLS.map((control) => <option key={control} value={control}>{control}</option>)}
              </select>
            </label>
            <label className="space-y-1.5 text-xs font-semibold text-text-secondary">
              Your color
              <select
                value={selectedColor}
                onChange={(event) => setSelectedColor(event.target.value)}
                className="block w-full rounded-xl border border-text-secondary/25 bg-background-tertiary px-3 py-2.5 text-sm font-medium text-text-primary focus:border-accent focus:outline-none"
              >
                <option value="random">Random color</option>
                <option value="white">Play white</option>
                <option value="black">Play black</option>
              </select>
            </label>
          </div>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={() => void handleCreateChallengeLink()}
              disabled={submitting}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-accent-hover disabled:opacity-50"
            >
              <Link2 className="h-4 w-4" />
              {submitting ? 'Creating link…' : 'Create challenge link'}
            </button>
            {challengeUrl && (
              <>
                <input
                  aria-label="Shareable challenge link"
                  readOnly
                  value={challengeUrl}
                  onFocus={(event) => event.currentTarget.select()}
                  className="min-w-0 flex-1 rounded-xl border border-text-secondary/20 bg-background px-3 py-2.5 text-xs text-text-primary"
                />
                <button
                  type="button"
                  onClick={() => void handleCopyChallengeLink()}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-text-secondary/20 px-4 py-2.5 text-sm font-semibold text-text-primary hover:bg-background-tertiary"
                >
                  <Copy className="h-4 w-4" />
                  Copy
                </button>
              </>
            )}
          </div>
        </section>

        {/* Search Username Section */}
        {!selectedPlayer ? (
          <div className="space-y-4">
            <div className="relative">
              <Search className="absolute left-4 top-3.5 w-4 h-4 text-text-secondary" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search registered username (e.g. alexander, sarah)..."
                className="w-full rounded-2xl bg-background-tertiary border border-text-secondary/25 pl-11 pr-4 py-3 text-text-primary text-sm focus:border-accent focus:outline-none"
              />
            </div>

            {searching && (
              <p className="text-xs text-text-secondary text-center py-2">Searching database…</p>
            )}

            {searchError && (
              <p className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-center text-sm text-red-300" role="alert">
                {searchError}
              </p>
            )}

            {searchResults.length > 0 && (
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {searchResults.map((player) => (
                  <button
                    type="button"
                    key={player.id}
                    onClick={() => setSelectedPlayer(player)}
                    className="flex w-full items-center justify-between p-3.5 rounded-2xl bg-background-tertiary hover:bg-background border border-text-secondary/15 hover:border-accent/40 text-left transition-all group focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-accent/20 text-accent font-bold flex items-center justify-center text-sm group-hover:bg-accent group-hover:text-white transition-colors">
                        {player.username.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <p className="font-bold text-sm text-text-primary group-hover:text-accent transition-colors">
                          @{player.username}
                        </p>
                        <p className="text-xs text-text-secondary">
                          {player.full_name || 'Chess Player'} · Rating: <strong className="text-text-primary">{player.rating}</strong>
                        </p>
                      </div>
                    </div>
                    <span className="px-3 py-1.5 bg-accent/20 text-accent text-xs font-semibold rounded-xl group-hover:bg-accent group-hover:text-white transition-colors">
                      Select Player
                    </span>
                  </button>
                ))}
              </div>
            )}

            {searchQuery.trim().length >= 2 && !searching && !searchError && searchResults.length === 0 && (
              <div className="p-6 text-center text-text-secondary text-sm bg-background-tertiary rounded-2xl border border-text-secondary/10">
                No registered players found matching &quot;{searchQuery}&quot;.
              </div>
            )}
          </div>
        ) : (
          /* Configure & Send Invitation */
          <div className="space-y-6">
            <div className="flex items-center justify-between p-4 bg-background-tertiary rounded-2xl border border-accent/30">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-full bg-accent text-white font-bold flex items-center justify-center text-lg shadow-md shadow-accent/30">
                  {selectedPlayer.username.charAt(0).toUpperCase()}
                </div>
                <div>
                  <p className="font-bold text-base text-text-primary">@{selectedPlayer.username}</p>
                  <p className="text-xs text-text-secondary">Rating: {selectedPlayer.rating}</p>
                </div>
              </div>
              <button
                onClick={() => setSelectedPlayer(null)}
                className="text-xs text-text-secondary hover:text-text-primary underline"
              >
                Change Player
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Time Control */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-text-secondary uppercase tracking-wider">
                  Time Control
                </label>
                <select
                  value={timeControl}
                  onChange={(e) => setTimeControl(e.target.value)}
                  className="w-full rounded-xl bg-background-tertiary border border-text-secondary/25 px-3 py-2.5 text-text-primary text-sm font-medium focus:border-accent focus:outline-none"
                >
                  {TIME_CONTROLS.map((tc) => (
                    <option key={tc} value={tc}>{tc} Blitz / Rapid</option>
                  ))}
                </select>
              </div>

              {/* Game Mode */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-text-secondary uppercase tracking-wider">
                  Game Mode
                </label>
                <select
                  value={gameMode}
                  onChange={(e) => setGameMode(e.target.value)}
                  className="w-full rounded-xl bg-background-tertiary border border-text-secondary/25 px-3 py-2.5 text-text-primary text-sm font-medium focus:border-accent focus:outline-none"
                >
                  <option value="standard">Standard Rated</option>
                  <option value="rapid">Rapid Match</option>
                  <option value="blitz">Blitz Match</option>
                </select>
              </div>

              {/* Color Choice */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-text-secondary uppercase tracking-wider">
                  Your Color
                </label>
                <select
                  value={selectedColor}
                  onChange={(e) => setSelectedColor(e.target.value)}
                  className="w-full rounded-xl bg-background-tertiary border border-text-secondary/25 px-3 py-2.5 text-text-primary text-sm font-medium focus:border-accent focus:outline-none"
                >
                  <option value="random">Random Color</option>
                  <option value="white">Play White</option>
                  <option value="black">Play Black</option>
                </select>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-text-secondary/15">
              <button
                onClick={() => setSelectedPlayer(null)}
                className="px-5 py-2.5 rounded-xl border border-text-secondary/20 text-text-secondary hover:text-text-primary text-sm font-semibold transition-colors"
              >
                Back
              </button>
              <button
                onClick={() => void handleSendInvite(selectedPlayer)}
                disabled={submitting}
                className="px-6 py-2.5 rounded-xl bg-accent hover:bg-accent-hover text-white text-sm font-bold shadow-lg shadow-accent/25 transition-colors disabled:opacity-50 flex items-center gap-2"
              >
                <UserPlus className="w-4 h-4" />
                <span>{submitting ? 'Sending Invite…' : `Send Invite to @${selectedPlayer.username}`}</span>
              </button>
            </div>
          </div>
        )}

        {/* Sent invitations, including recently accepted games */}
        {sentInvitations.length > 0 && (
          <section className="mt-6 border-t border-text-secondary/15 pt-4 sm:mt-8 sm:pt-5">
            <button
              ref={sentInvitationsToggleRef}
              type="button"
              onClick={() => setSentInvitationsOpen((open) => !open)}
              aria-expanded={sentInvitationsOpen}
              aria-controls="sent-invitations-panel"
              className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border border-text-secondary/15 bg-background-tertiary px-3 py-2.5 text-start text-sm font-semibold text-text-primary transition-colors hover:border-accent/40 hover:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <span className="flex min-w-0 items-center gap-2">
                <Clock className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                <span>{t('sentInvitations')} ({sentInvitations.length})</span>
              </span>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-text-secondary transition-transform ${sentInvitationsOpen ? 'rotate-180' : ''}`}
                aria-hidden="true"
              />
            </button>
            {sentInvitationsOpen && (
              <div
                id="sent-invitations-panel"
                role="region"
                aria-labelledby="sent-invitations-heading"
                className="mt-3 overflow-hidden rounded-2xl border border-text-secondary/15 bg-background-secondary shadow-lg"
              >
                <div className="flex items-center justify-between gap-3 border-b border-text-secondary/10 px-3 py-2.5 sm:px-4">
                  <h3 id="sent-invitations-heading" className="text-sm font-bold text-text-primary">
                    {t('sentInvitations')}
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setSentInvitationsOpen(false);
                      sentInvitationsToggleRef.current?.focus();
                    }}
                    aria-label={t('closeSentInvitations')}
                    title={t('closeSentInvitations')}
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-text-secondary transition-colors hover:bg-background-tertiary hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
                <div
                  role="group"
                  aria-label={t('sentInvitations')}
                  tabIndex={0}
                  className="max-h-64 space-y-2 overflow-y-auto overscroll-contain p-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent sm:p-3"
                >
                  {sentInvitations.map((inv) => {
                    const acceptedGameId = inv.status === 'accepted' ? inv.game_id : null;
                    const expiry = inv.status === 'pending' ? getInvitationExpiry(inv.expires_at, now) : null;
                    const createdAt = formatInvitationDate(inv.created_at, language);
                    const statusText = acceptedGameId
                      ? t('notificationInvitationAccepted')
                      : expiry?.expired
                        ? t('invitationExpired')
                        : t('notificationWaiting');
                    return (
                      <div key={inv.id} className="flex flex-col gap-2 rounded-xl border border-text-secondary/10 bg-background-tertiary p-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0 flex-1">
                          <p className="flex flex-wrap items-baseline gap-x-1.5 text-sm font-semibold text-text-primary">
                            <span>{t('sentInvitationTo')}</span>
                            <strong className="break-words text-accent" dir="ltr">@{inv.receiver?.username || 'Player'}</strong>
                            <span className="text-text-secondary" aria-hidden="true">·</span>
                            <span className="whitespace-nowrap" dir="ltr">{inv.time_control}</span>
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                            <span
                              className={`rounded-full px-2 py-0.5 font-medium ${
                                acceptedGameId
                                  ? 'bg-green-500/10 text-green-700 dark:text-green-300'
                                  : expiry?.expired
                                    ? 'bg-red-500/10 text-red-700 dark:text-red-300'
                                    : 'bg-accent/10 text-accent'
                              }`}
                            >
                              {statusText}
                            </span>
                            {createdAt && (
                              <span className="text-text-secondary">
                                {t('invitationCreatedAt')}: {createdAt}
                              </span>
                            )}
                            {expiry && !expiry.expired && (
                              <span className="text-accent">
                                {t('invitationExpiresIn')} {expiry.countdown}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center justify-end">
                          {acceptedGameId ? (
                            <Link
                              href={`/game/${encodeURIComponent(acceptedGameId)}`}
                              onClick={onClose}
                              className="inline-flex min-h-9 items-center rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-background-tertiary"
                            >
                              {t('play')}
                            </Link>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void handleRespond(inv.id, 'cancel')}
                              disabled={submitting || Boolean(expiry?.expired)}
                              className="min-h-9 rounded-lg border border-text-secondary/20 bg-background px-3 py-1.5 text-xs font-semibold text-text-secondary transition-colors hover:bg-red-500/10 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-50 dark:hover:text-red-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                            >
                              {t('cancelSentInvitation')}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
        )}

        </div>
      </div>
    </div>
  );
}
