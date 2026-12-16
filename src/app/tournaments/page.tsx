'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CalendarDays,
  CalendarPlus,
  Check,
  CircleAlert,
  ListFilter,
  LoaderCircle,
  LogIn,
  Radio,
  Send,
  Trophy,
  UserPlus,
  X,
} from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { cn, getErrorMessage } from '@/lib/utils';
import { supabase } from '@/lib/supabase/client';

interface Tournament {
  id: string;
  name: string;
  description: string | null;
  format: 'arena' | 'swiss' | 'knockout' | 'round_robin';
  status: 'upcoming' | 'live' | 'completed';
  timeControl: string;
  startDate: string;
  maxParticipants: number;
  participantsCount: number;
  organizerId: string | null;
  clubName: string | null;
  isRated: boolean;
  isParticipant: boolean;
}

interface OrganizerClub {
  id: string;
  name: string;
}

interface TournamentInvitation {
  id: string;
  tournamentId: string;
  tournamentName: string;
  inviterUsername: string;
}

const TOURNAMENT_FILTER_ICONS = {
  all: ListFilter,
  live: Radio,
  upcoming: CalendarDays,
};

function getDefaultStartDate() {
  const date = new Date(Date.now() + 60 * 60 * 1000);
  date.setMinutes(0, 0, 0);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function getTournamentActionError(error: unknown, fallback: string) {
  const code = typeof error === 'object' && error !== null && 'code' in error
    ? error.code
    : null;

  if (code === 'PGRST202' || code === '42883') {
    return 'Tournament invitation database functions are missing. Run the latest SQL update in Supabase.';
  }
  if (code === '42501') {
    return 'You are not authorized to perform this action. Sign in again and confirm the latest SQL update was applied.';
  }
  if (code === '23503') {
    return 'Your account is missing its player profile. Apply the latest compatibility SQL in Supabase, then sign in again.';
  }
  return getErrorMessage(error, fallback);
}

export default function TournamentsPage() {
  const { user } = useAuth();
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [organizerClubs, setOrganizerClubs] = useState<OrganizerClub[]>([]);
  const [newName, setNewName] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newFormat, setNewFormat] = useState<Tournament['format']>('swiss');
  const [newTimeControl, setNewTimeControl] = useState('3+2');
  const [newStartDate, setNewStartDate] = useState(getDefaultStartDate);
  const [newCapacity, setNewCapacity] = useState(32);
  const [newClubId, setNewClubId] = useState('');
  const [newIsRated, setNewIsRated] = useState(false);
  const [filter, setFilter] = useState<'all' | 'live' | 'upcoming'>('all');
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [invitingId, setInvitingId] = useState<string | null>(null);
  const [respondingId, setRespondingId] = useState<string | null>(null);
  const [inviteUsernames, setInviteUsernames] = useState<Record<string, string>>({});
  const [invitations, setInvitations] = useState<TournamentInvitation[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadTournaments = useCallback(async () => {
    if (!supabase) {
      setError('Tournament data is unavailable because the database is not configured.');
      setLoading(false);
      return;
    }

    setError(null);
    try {
      const { data, error: tournamentsError } = await supabase
        .from('tournaments')
        .select('id, name, description, format, status, time_control, start_date, max_participants, organizer_id, club_id, is_rated')
        .order('start_date', { ascending: true });
      if (tournamentsError) throw tournamentsError;

      const tournamentRows = data ?? [];
      const ids = tournamentRows.map((tournament) => tournament.id);
      const clubIds = [...new Set(tournamentRows.flatMap((tournament) => tournament.club_id ? [tournament.club_id] : []))];
      let registrationRows: Array<{ tournament_id: string; user_id: string }> = [];
      let clubNames = new Map<string, string>();
      if (ids.length > 0) {
        const { data: registrations, error: registrationError } = await supabase
          .from('tournament_players')
          .select('tournament_id, user_id')
          .in('tournament_id', ids);
        if (registrationError) throw registrationError;
        registrationRows = registrations ?? [];
      }
      if (clubIds.length > 0) {
        const { data: clubs, error: clubsError } = await supabase
          .from('clubs')
          .select('id, name')
          .in('id', clubIds);
        if (clubsError) throw clubsError;
        clubNames = new Map((clubs ?? []).map((club) => [club.id, club.name]));
      }

      const counts = new Map<string, number>();
      for (const registration of registrationRows) {
        counts.set(registration.tournament_id, (counts.get(registration.tournament_id) ?? 0) + 1);
      }
      setTournaments(tournamentRows.map((tournament) => ({
        id: tournament.id,
        name: tournament.name,
        description: tournament.description,
        format: tournament.format,
        status: tournament.status,
        timeControl: tournament.time_control,
        startDate: tournament.start_date,
        maxParticipants: tournament.max_participants ?? 64,
        participantsCount: counts.get(tournament.id) ?? 0,
        organizerId: tournament.organizer_id,
        clubName: tournament.club_id ? clubNames.get(tournament.club_id) ?? null : null,
        isRated: tournament.is_rated,
        isParticipant: registrationRows.some((row) => row.tournament_id === tournament.id && row.user_id === user?.id),
      })));
    } catch (loadError) {
      console.error('Unable to load tournaments:', loadError);
      const code = typeof loadError === 'object' && loadError !== null && 'code' in loadError
        ? loadError.code
        : null;
      setError(
        code === 'PGRST205' || code === '42703'
          ? 'The tournament database update is missing. Run sql/fix_matchmaking_and_seed_puzzles.sql in the Supabase SQL Editor.'
          : getErrorMessage(loadError, 'Unable to load tournaments.')
      );
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadTournaments();
  }, [loadTournaments]);

  const loadOrganizerClubs = useCallback(async () => {
    if (!user || !supabase) {
      setOrganizerClubs([]);
      return;
    }

    try {
      const { data: memberships, error: membershipsError } = await supabase
        .from('club_members')
        .select('club_id')
        .eq('user_id', user.id)
        .in('role', ['owner', 'admin', 'moderator']);
      if (membershipsError) throw membershipsError;
      const ids = [...new Set((memberships ?? []).map((membership) => membership.club_id))];
      if (ids.length === 0) {
        setOrganizerClubs([]);
        return;
      }

      const { data: clubs, error: clubsError } = await supabase
        .from('clubs')
        .select('id, name')
        .in('id', ids)
        .order('name', { ascending: true });
      if (clubsError) throw clubsError;
      setOrganizerClubs(clubs ?? []);
    } catch (loadError) {
      console.error('Unable to load club tournament permissions:', loadError);
      setError(getErrorMessage(loadError, 'Unable to load clubs for tournament creation.'));
    }
  }, [user]);

  useEffect(() => {
    void loadOrganizerClubs();
  }, [loadOrganizerClubs]);

  const loadInvitations = useCallback(async () => {
    if (!user || !supabase) {
      setInvitations([]);
      return;
    }

    try {
      const { data: rows, error: invitationError } = await supabase
        .from('tournament_invitations')
        .select('id, tournament_id, inviter_id')
        .eq('invitee_id', user.id)
        .eq('status', 'pending')
        .order('created_at', { ascending: false });
      if (invitationError) throw invitationError;

      const invitations = rows ?? [];
      if (invitations.length === 0) {
        setInvitations([]);
        return;
      }

      const tournamentIds = [...new Set(invitations.map((invitation) => invitation.tournament_id))];
      const inviterIds = [...new Set(invitations.map((invitation) => invitation.inviter_id))];
      const [{ data: tournamentRows, error: tournamentError }, { data: inviterRows, error: inviterError }] = await Promise.all([
        supabase.from('tournaments').select('id, name').in('id', tournamentIds),
        supabase.from('profiles').select('id, username').in('id', inviterIds),
      ]);
      if (tournamentError) throw tournamentError;
      if (inviterError) throw inviterError;

      const tournamentNames = new Map((tournamentRows ?? []).map((row) => [row.id, row.name]));
      const inviterNames = new Map((inviterRows ?? []).map((row) => [row.id, row.username]));
      setInvitations(invitations.map((invitation) => ({
        id: invitation.id,
        tournamentId: invitation.tournament_id,
        tournamentName: tournamentNames.get(invitation.tournament_id) ?? 'Tournament',
        inviterUsername: inviterNames.get(invitation.inviter_id) ?? 'A player',
      })));
    } catch (loadError) {
      console.error('Unable to load tournament invitations:', loadError);
      setError(getTournamentActionError(loadError, 'Unable to load tournament invitations.'));
    }
  }, [user]);

  useEffect(() => {
    void loadInvitations();
  }, [loadInvitations]);

  const filteredTournaments = tournaments.filter((tournament) => (
    filter === 'all' || tournament.status === filter
  ));

  const handleCreateTournament = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user || !supabase) {
      setError('Sign in to create a tournament.');
      return;
    }

    const startsAt = new Date(newStartDate);
    if (!Number.isFinite(startsAt.getTime()) || startsAt.getTime() < Date.now() + 5 * 60_000) {
      setError('Choose a start time at least five minutes from now.');
      return;
    }

    setCreating(true);
    setError(null);
    setNotice(null);
    try {
      const { error: createError } = await supabase.rpc('create_tournament', {
        p_name: newName.trim(),
        p_description: newDescription.trim() || null,
        p_format: newFormat,
        p_time_control: newTimeControl,
        p_start_date: startsAt.toISOString(),
        p_max_participants: newCapacity,
        p_club_id: newClubId || null,
        p_is_rated: newIsRated,
      });
      if (createError) throw createError;
      setNewName('');
      setNewDescription('');
      setNewCapacity(32);
      setNewClubId('');
      setNewIsRated(false);
      setNewStartDate(getDefaultStartDate());
      setNotice('Tournament created and published.');
      await loadTournaments();
    } catch (createError) {
      console.error('Unable to create tournament:', createError);
      setError(getTournamentActionError(createError, 'Unable to create tournament.'));
    } finally {
      setCreating(false);
    }
  };

  const handleJoin = async (tournament: Tournament) => {
    if (!user || !supabase) {
      setError('Sign in to register for a tournament.');
      return;
    }
    if (tournament.status === 'completed' || tournament.participantsCount >= tournament.maxParticipants) {
      setError('This tournament is closed to new registrations.');
      return;
    }

    setJoiningId(tournament.id);
    setError(null);
    try {
      const { data, error: joinError } = await supabase.rpc('join_tournament', {
        p_tournament_id: tournament.id,
      });
      if (joinError) throw joinError;
      if (data?.status === 'already_registered') {
        setError('You are already registered for this tournament.');
        return;
      }
      if (data?.status !== 'registered') {
        throw new Error('The tournament service returned an unexpected response.');
      }
      await loadTournaments();
    } catch (joinError) {
      console.error('Unable to register for tournament:', joinError);
      setError(getTournamentActionError(joinError, 'Unable to register for tournament.'));
    } finally {
      setJoiningId(null);
    }
  };

  const handleInvite = async (event: FormEvent, tournament: Tournament) => {
    event.preventDefault();
    const username = inviteUsernames[tournament.id]?.trim() ?? '';
    if (!user || !supabase) {
      setError('Sign in to invite players to a tournament.');
      return;
    }
    if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) {
      setError('Enter a username containing 3–20 letters, numbers, or underscores.');
      return;
    }

    setInvitingId(tournament.id);
    setError(null);
    setNotice(null);
    try {
      const { data, error: inviteError } = await supabase.rpc('invite_tournament_player', {
        p_tournament_id: tournament.id,
        p_username: username,
      });
      if (inviteError) throw inviteError;
      if (data?.status === 'already_registered') {
        setNotice(`${username} is already registered for ${tournament.name}.`);
      } else if (data?.status === 'already_invited') {
        setNotice(`An invitation for ${username} is already pending.`);
      } else if (data?.status === 'invited') {
        setNotice(`Tournament invitation sent to ${username}.`);
        setInviteUsernames((current) => ({ ...current, [tournament.id]: '' }));
      } else {
        throw new Error('The tournament invitation service returned an unexpected response.');
      }
    } catch (inviteError) {
      console.error('Unable to invite player to tournament:', inviteError);
      setError(getTournamentActionError(inviteError, 'Unable to send tournament invitation.'));
    } finally {
      setInvitingId(null);
    }
  };

  const handleInvitationResponse = async (invitation: TournamentInvitation, accept: boolean) => {
    if (!supabase) return;
    setRespondingId(invitation.id);
    setError(null);
    setNotice(null);
    try {
      const { data, error: responseError } = await supabase.rpc('respond_tournament_invitation', {
        p_invitation_id: invitation.id,
        p_accept: accept,
      });
      if (responseError) throw responseError;
      if (!['accepted', 'declined', 'already_registered'].includes(data?.status)) {
        throw new Error('The tournament invitation service returned an unexpected response.');
      }
      setNotice(accept ? `You joined ${invitation.tournamentName}.` : `Invitation declined.`);
      await Promise.all([loadTournaments(), loadInvitations()]);
    } catch (responseError) {
      console.error('Unable to respond to tournament invitation:', responseError);
      setError(getTournamentActionError(responseError, 'Unable to respond to invitation.'));
    } finally {
      setRespondingId(null);
    }
  };

  return (
    <div className="px-4 py-8 text-text-primary">
      <div className="mx-auto max-w-7xl">
        <div className="mb-8 flex flex-col items-start justify-between gap-4 md:flex-row md:items-center">
          <div>
            <h1 className="flex items-center gap-3 text-3xl font-bold md:text-4xl">
              <Trophy className="h-7 w-7 text-accent-light" aria-hidden="true" />
              Tournaments
            </h1>
            <p className="mt-1 text-text-secondary">Browse and register for scheduled tournaments.</p>
          </div>
          <div className="flex gap-2 rounded-lg border border-text-secondary/10 bg-background-secondary p-1">
            {(['all', 'live', 'upcoming'] as const).map((value) => (
              <button
                key={value}
                onClick={() => setFilter(value)}
                aria-pressed={filter === value}
                className={cn(
                  'inline-flex min-h-10 items-center gap-1.5 rounded-md px-3 py-2 text-sm font-medium capitalize transition-colors sm:px-4',
                  filter === value ? 'bg-accent text-white' : 'text-text-secondary hover:text-text-primary'
                )}
              >
                {(() => {
                  const Icon = TOURNAMENT_FILTER_ICONS[value];
                  return <Icon className="h-4 w-4" aria-hidden="true" />;
                })()}
                {value}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div role="alert" className="mb-5 flex items-start gap-2 break-words rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-red-300">
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
            {error}
            {!user && !error.toLowerCase().includes('database update') && (
              <Link href="/auth/login" className="ms-2 inline-flex items-center gap-1 underline">
                <LogIn className="h-4 w-4" aria-hidden="true" />
                Sign in
              </Link>
            )}
            </span>
          </div>
        )}
        {notice && <p role="status" className="mb-5 rounded-lg border border-green-500/30 bg-green-500/10 p-4 text-green-300">{notice}</p>}

        {user && (
          <section className="mb-8 rounded-xl border border-accent/20 bg-background-secondary p-5 md:p-6">
            <div className="mb-4">
              <h2 className="flex items-center gap-2 text-xl font-bold">
                <CalendarPlus className="h-5 w-5 text-accent-light" aria-hidden="true" />
                Create a tournament
              </h2>
              <p className="mt-1 text-sm text-text-secondary">
                Schedule an event, choose its format and clock, and publish it for players to join.
              </p>
            </div>
            <form onSubmit={(event) => void handleCreateTournament(event)} className="grid gap-4 md:grid-cols-2">
              <label className="text-sm text-text-secondary">
                Tournament name
                <input
                  required
                  minLength={3}
                  maxLength={80}
                  value={newName}
                  onChange={(event) => setNewName(event.target.value)}
                  placeholder="Friday rapid arena"
                  className="mt-1 w-full rounded-lg border border-text-secondary/20 bg-background-tertiary px-3 py-2 text-text-primary"
                />
              </label>
              <label className="text-sm text-text-secondary">
                Organizer
                <select
                  value={newClubId}
                  onChange={(event) => setNewClubId(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-text-secondary/20 bg-background-tertiary px-3 py-2 text-text-primary"
                >
                  <option value="">My tournament</option>
                  {organizerClubs.map((club) => <option key={club.id} value={club.id}>{club.name}</option>)}
                </select>
                {organizerClubs.length === 0 && (
                  <span className="mt-1 block text-xs">
                    Want a club event? <Link href="/clubs" className="text-accent hover:underline">Create a club</Link> first.
                  </span>
                )}
              </label>
              <label className="text-sm text-text-secondary">
                Format
                <select
                  value={newFormat}
                  onChange={(event) => setNewFormat(event.target.value as Tournament['format'])}
                  className="mt-1 w-full rounded-lg border border-text-secondary/20 bg-background-tertiary px-3 py-2 text-text-primary"
                >
                  <option value="arena">Arena — play continuously during the event</option>
                  <option value="swiss">Swiss — pair players by score each round</option>
                  <option value="knockout">Knockout — elimination bracket</option>
                  <option value="round_robin">Round robin — everyone plays everyone</option>
                </select>
              </label>
              <label className="text-sm text-text-secondary">
                Time control
                <select
                  value={newTimeControl}
                  onChange={(event) => setNewTimeControl(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-text-secondary/20 bg-background-tertiary px-3 py-2 text-text-primary"
                >
                  {['1+0', '3+0', '3+2', '5+0', '10+0', '10+5', '15+10'].map((control) => (
                    <option key={control} value={control}>{control.replace('+', ' min + ')} sec</option>
                  ))}
                </select>
              </label>
              <label className="text-sm text-text-secondary">
                Start date and time
                <input
                  required
                  type="datetime-local"
                  min={getDefaultStartDate()}
                  value={newStartDate}
                  onChange={(event) => setNewStartDate(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-text-secondary/20 bg-background-tertiary px-3 py-2 text-text-primary"
                />
              </label>
              <label className="text-sm text-text-secondary">
                Player limit
                <input
                  required
                  type="number"
                  min={2}
                  max={512}
                  value={newCapacity}
                  onChange={(event) => setNewCapacity(Number(event.target.value))}
                  className="mt-1 w-full rounded-lg border border-text-secondary/20 bg-background-tertiary px-3 py-2 text-text-primary"
                />
              </label>
              <label className="text-sm text-text-secondary md:col-span-2">
                Description
                <textarea
                  maxLength={1000}
                  rows={2}
                  value={newDescription}
                  onChange={(event) => setNewDescription(event.target.value)}
                  placeholder="Share the rules and event details with players."
                  className="mt-1 w-full rounded-lg border border-text-secondary/20 bg-background-tertiary px-3 py-2 text-text-primary"
                />
              </label>
              <label className="flex items-start gap-3 text-sm text-text-secondary md:col-span-2">
                <input
                  type="checkbox"
                  checked={newIsRated}
                  onChange={(event) => setNewIsRated(event.target.checked)}
                  className="mt-1 accent-accent"
                />
                <span>
                  Rated event
                  <span className="mt-0.5 block text-xs">This marks the event as rated; competitive rating updates are not active yet.</span>
                </span>
              </label>
              <div className="flex justify-end md:col-span-2">
                <button
                  type="submit"
                  disabled={creating}
                  className="arena-button-primary"
                >
                  {creating
                    ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                    : <CalendarPlus className="h-4 w-4" aria-hidden="true" />}
                  {creating ? 'Publishing…' : 'Publish tournament'}
                </button>
              </div>
            </form>
          </section>
        )}

        {user && invitations.length > 0 && (
          <section className="mb-8 rounded-xl border border-accent/20 bg-background-secondary p-5">
            <h2 className="mb-3 flex items-center gap-2 text-xl font-bold">
              <Send className="h-5 w-5 text-accent-light" aria-hidden="true" />
              Tournament invitations
            </h2>
            <ul className="space-y-3">
              {invitations.map((invitation) => (
                <li key={invitation.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-background-tertiary p-4">
                  <p><strong>{invitation.inviterUsername}</strong> invited you to <strong>{invitation.tournamentName}</strong>.</p>
                  <div className="flex gap-2">
                    <button
                      onClick={() => void handleInvitationResponse(invitation, true)}
                      disabled={respondingId === invitation.id}
                      className="arena-button-primary min-h-11 px-3 py-2 text-xs"
                    >
                      {respondingId === invitation.id
                        ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                        : <Check className="h-4 w-4" aria-hidden="true" />}
                      Accept
                    </button>
                    <button
                      onClick={() => void handleInvitationResponse(invitation, false)}
                      disabled={respondingId === invitation.id}
                      className="arena-button-secondary min-h-11 px-3 py-2 text-xs"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                      Decline
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {loading ? (
          <p role="status" className="flex items-center gap-2 text-text-secondary">
            <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
            Loading tournaments…
          </p>
        ) : filteredTournaments.length === 0 ? (
          <div className="rounded-xl bg-background-secondary p-8 text-center">
            <p className="text-text-secondary">
              {error ? 'Tournament listings could not be loaded.' : 'No tournaments are available for this filter.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {filteredTournaments.map((tournament) => {
              const isFull = tournament.participantsCount >= tournament.maxParticipants;
              const closed = tournament.status === 'completed' || isFull;
              return (
                <article key={tournament.id} className="flex flex-col justify-between rounded-xl border border-text-secondary/10 bg-background-secondary p-6">
                  <div>
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-background-tertiary px-3 py-1 text-xs font-semibold uppercase">
                        {tournament.status === 'live'
                          ? <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                          : tournament.status === 'upcoming'
                            ? <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                            : <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                        {tournament.status}
                      </span>
                      <span className="rounded bg-background-tertiary px-2 py-1 font-mono text-xs text-text-secondary">
                        {tournament.format} · {tournament.timeControl}
                      </span>
                    </div>
                    <h2 className="mb-2 text-xl font-bold">{tournament.name}</h2>
                    <div className="mb-2 flex flex-wrap gap-2 text-xs">
                      {tournament.clubName && <span className="rounded-full bg-accent/15 px-2.5 py-1 text-accent">{tournament.clubName}</span>}
                      {tournament.isRated && <span className="rounded-full bg-background-tertiary px-2.5 py-1 text-text-secondary">Rated</span>}
                    </div>
                    {tournament.description && <p className="text-sm text-text-secondary">{tournament.description}</p>}
                  </div>
                  <div className="mt-5 border-t border-text-secondary/10 pt-4">
                    <p className="mb-4 flex justify-between text-sm text-text-secondary">
                      <span>Players: {tournament.participantsCount}/{tournament.maxParticipants}</span>
                      <time dateTime={tournament.startDate}>
                        {new Date(tournament.startDate).toLocaleString(undefined, {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
                      </time>
                    </p>
                    <button
                      onClick={() => void handleJoin(tournament)}
                      disabled={joiningId === tournament.id || closed}
                      className="arena-button-primary w-full py-3"
                    >
                      {joiningId === tournament.id
                        ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                        : <UserPlus className="h-4 w-4" aria-hidden="true" />}
                      {joiningId === tournament.id ? 'Registering…' : closed ? 'Registration closed' : 'Register'}
                    </button>
                    {user && (tournament.isParticipant || tournament.organizerId === user.id) && (
                      <form onSubmit={(event) => void handleInvite(event, tournament)} className="mt-4 flex gap-2">
                        <input
                          type="text"
                          aria-label={`Username to invite to ${tournament.name}`}
                          placeholder="Invite by username"
                          minLength={3}
                          maxLength={20}
                          pattern="[A-Za-z0-9_]{3,20}"
                          value={inviteUsernames[tournament.id] ?? ''}
                          onChange={(event) => setInviteUsernames((current) => ({ ...current, [tournament.id]: event.target.value }))}
                          disabled={invitingId === tournament.id || tournament.status === 'completed'}
                          className="min-w-0 flex-1 rounded-lg border border-text-secondary/20 bg-background-tertiary px-3 py-2 text-text-primary"
                        />
                        <button
                          type="submit"
                          disabled={invitingId === tournament.id || tournament.status === 'completed'}
                          className="arena-button-secondary min-h-11 px-3 py-2 text-xs"
                        >
                          {invitingId === tournament.id
                            ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                            : <Send className="h-4 w-4 text-accent" aria-hidden="true" />}
                          {invitingId === tournament.id ? 'Sending…' : 'Invite'}
                        </button>
                      </form>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
