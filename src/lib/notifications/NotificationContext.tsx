'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n/context';
import { supabase } from '@/lib/supabase/client';

export type NotificationCategory = 'friends' | 'invitations' | 'games' | 'system';
export type NotificationFilter = 'all' | NotificationCategory;
export type SoundEvent = NotificationCategory;

export interface ArenaNotification {
  id: string;
  category: NotificationCategory;
  title: string;
  description: string;
  createdAt: string;
  href: string;
  actorName?: string;
  action?: {
    type: 'friend' | 'invitation';
    id: string;
  };
}

export interface NotificationToast {
  id: string;
  title: string;
  description: string;
  href: string;
  category: NotificationCategory;
}

export interface NotificationSoundPreferences {
  muted: boolean;
  volume: number;
  events: Record<SoundEvent, boolean>;
}

type RealtimeStatus = 'connecting' | 'connected' | 'partial' | 'offline';

interface NotificationContextValue {
  notifications: ArenaNotification[];
  unreadCount: number;
  loading: boolean;
  loadError: boolean;
  realtimeStatus: RealtimeStatus;
  toasts: NotificationToast[];
  sound: NotificationSoundPreferences;
  soundError: string | null;
  refresh: () => Promise<void>;
  markAllRead: () => void;
  respondToFriendRequest: (friendshipId: string, action: 'accept' | 'decline') => Promise<void>;
  respondToInvitation: (invitationId: string, action: 'accept' | 'decline') => Promise<string | null>;
  dismissToast: (toastId: string) => void;
  updateSound: (update: Partial<NotificationSoundPreferences>) => void;
  updateSoundEvent: (event: SoundEvent, enabled: boolean) => void;
  testSound: () => void;
}

interface FriendshipRecord {
  id: string;
  user_id: string;
  friend_id: string;
  status: 'pending' | 'accepted' | 'blocked';
  created_at: string;
}

interface InvitationRecord {
  id: string;
  sender_id: string;
  receiver_id: string;
  status: 'pending' | 'accepted' | 'declined' | 'expired' | 'cancelled';
  game_id: string | null;
  game_mode: string;
  time_control: string;
  expires_at: string;
  created_at: string;
  updated_at: string;
  sender?: { username: string | null; avatar_url: string | null } | null;
  receiver?: { username: string | null; avatar_url: string | null } | null;
}

interface GameRecord {
  id: string;
  white_player_id: string | null;
  black_player_id: string | null;
  status: string;
  result: string;
  updated_at: string;
}

interface MessageRecord {
  id: string;
  sender_id: string;
  body: string;
  created_at: string;
}

interface ProfileRecord {
  id: string;
  username: string | null;
  avatar_url: string | null;
}

const SOUND_STORAGE_KEY = 'chessarena_notification_sound_v1';
const READ_STORAGE_PREFIX = 'chessarena_notifications_read_v1:';
const READ_IDS_STORAGE_PREFIX = 'chessarena_notifications_read_ids_v1:';
const DEFAULT_SOUND: NotificationSoundPreferences = {
  muted: false,
  volume: 0.45,
  events: { friends: true, invitations: true, games: true, system: true },
};

const NotificationContext = createContext<NotificationContextValue | null>(null);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function safeDate(value: string | null | undefined, fallback: string) {
  return value && Number.isFinite(Date.parse(value)) ? value : fallback;
}

function readSoundPreferences(): NotificationSoundPreferences {
  try {
    const saved = localStorage.getItem(SOUND_STORAGE_KEY);
    if (!saved) return DEFAULT_SOUND;
    const parsed: unknown = JSON.parse(saved);
    if (!isRecord(parsed)) return DEFAULT_SOUND;
    const events = isRecord(parsed.events) ? parsed.events : {};
    const volume = typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
      ? Math.max(0, Math.min(1, parsed.volume))
      : DEFAULT_SOUND.volume;
    return {
      muted: parsed.muted === true,
      volume,
      events: {
        friends: events.friends !== false,
        invitations: events.invitations !== false,
        games: events.games !== false,
        system: events.system !== false,
      },
    };
  } catch (error) {
    console.error('Unable to read notification sound preferences:', error);
    return DEFAULT_SOUND;
  }
}

export function NotificationProvider({ children }: { children: ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const { t } = useI18n();
  const userId = user?.id ?? null;
  const [notifications, setNotifications] = useState<ArenaNotification[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [lastReadAt, setLastReadAt] = useState(0);
  const [readIds, setReadIds] = useState<Set<string>>(() => new Set());
  const [realtimeStatus, setRealtimeStatus] = useState<RealtimeStatus>('offline');
  const [toasts, setToasts] = useState<NotificationToast[]>([]);
  const [sound, setSound] = useState(DEFAULT_SOUND);
  const [soundError, setSoundError] = useState<string | null>(null);
  const lastReadAtRef = useRef(0);
  const readIdsRef = useRef(new Set<string>());
  const seenEventIdsRef = useRef(new Set<string>());
  const toastTimersRef = useRef(new Map<string, number>());
  const refreshRequestRef = useRef(0);
  const activeUserIdRef = useRef<string | null>(null);

  const addToast = useCallback((toast: Omit<NotificationToast, 'id'>) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    setToasts((current) => [...current.slice(-3), { ...toast, id }]);
    const timer = window.setTimeout(() => {
      setToasts((current) => current.filter((entry) => entry.id !== id));
      toastTimersRef.current.delete(id);
    }, 6500);
    toastTimersRef.current.set(id, timer);
  }, []);

  const playSound = useCallback((event: SoundEvent) => {
    if (sound.muted || !sound.events[event] || sound.volume <= 0) return;
    const AudioContextConstructor = window.AudioContext;
    if (!AudioContextConstructor) {
      setSoundError(t('notificationSoundUnavailable'));
      return;
    }

    try {
      const audioContext = new AudioContextConstructor();
      void audioContext.resume().catch((error: unknown) => {
        console.error('Unable to resume notification audio:', error);
        setSoundError(t('notificationSoundUnavailable'));
      });
      const gain = audioContext.createGain();
      gain.gain.value = sound.volume * 0.16;
      gain.connect(audioContext.destination);
      const oscillator = audioContext.createOscillator();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(event === 'invitations' ? 880 : 660, audioContext.currentTime);
      oscillator.connect(gain);
      oscillator.start();
      gain.gain.setTargetAtTime(0, audioContext.currentTime + 0.04, 0.12);
      oscillator.stop(audioContext.currentTime + 0.45);
      oscillator.onended = () => {
        void audioContext.close().catch((error: unknown) => {
          console.error('Unable to close notification audio context:', error);
        });
      };
      setSoundError(null);
    } catch (error) {
      console.error('Unable to play notification sound:', error);
      setSoundError(t('notificationSoundUnavailable'));
    }
  }, [sound, t]);

  const emitNotificationToast = useCallback((
    eventId: string,
    category: NotificationCategory,
    title: string,
    description: string,
    href: string,
  ) => {
    if (seenEventIdsRef.current.has(eventId)) return;
    seenEventIdsRef.current.add(eventId);
    addToast({ category, title, description, href });
    playSound(category);
  }, [addToast, playSound]);

  const refresh = useCallback(async () => {
    const requestId = ++refreshRequestRef.current;
    if (!userId) {
      setNotifications([]);
      setLoadError(false);
      setLoading(false);
      return;
    }
    if (!supabase) {
      setNotifications([]);
      setLoadError(true);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
    const timestamp = new Date().toISOString();
    const [friendshipsResult, invitationsResult, gamesResult, messagesResult] = await Promise.all([
      supabase.from('friendships')
        .select('id, user_id, friend_id, status, created_at')
        .or(`user_id.eq.${userId},friend_id.eq.${userId}`)
        .order('created_at', { ascending: false })
        .limit(50),
      supabase.from('game_invitations')
        .select('id, sender_id, receiver_id, status, game_id, game_mode, time_control, expires_at, created_at, updated_at, sender:profiles!game_invitations_sender_id_fkey(username, avatar_url), receiver:profiles!game_invitations_receiver_id_fkey(username, avatar_url)')
        .or(`sender_id.eq.${userId},receiver_id.eq.${userId}`)
        .order('updated_at', { ascending: false })
        .limit(50),
      supabase.from('games')
        .select('id, white_player_id, black_player_id, status, result, updated_at')
        .or(`white_player_id.eq.${userId},black_player_id.eq.${userId}`)
        .order('updated_at', { ascending: false })
        .limit(20),
      supabase.from('direct_messages')
        .select('id, sender_id, body, created_at')
        .eq('recipient_id', userId)
        .is('read_at', null)
        .order('created_at', { ascending: false })
        .limit(20),
    ]);

    const errors = [
      friendshipsResult.error,
      invitationsResult.error,
      gamesResult.error,
      messagesResult.error,
    ].filter(Boolean);

    const friendshipRows = (friendshipsResult.data ?? []) as FriendshipRecord[];
    const invitationRows: InvitationRecord[] = (invitationsResult.data ?? []).map((row) => ({
      ...row,
      sender: row.sender?.[0] ?? null,
      receiver: row.receiver?.[0] ?? null,
    }));
    const gameRows = (gamesResult.data ?? []) as GameRecord[];
    const messageRows = (messagesResult.data ?? []) as MessageRecord[];
    const profileIds = new Set<string>();

    friendshipRows.forEach((row) => {
      profileIds.add(row.user_id);
      profileIds.add(row.friend_id);
    });
    messageRows.forEach((row) => profileIds.add(row.sender_id));
    gameRows.forEach((row) => {
      const opponentId = row.white_player_id === userId ? row.black_player_id : row.white_player_id;
      if (opponentId) profileIds.add(opponentId);
    });
    let profileRows: ProfileRecord[] = [];
    if (profileIds.size > 0) {
      const profileResult = await supabase.from('profiles')
        .select('id, username, avatar_url')
        .in('id', [...profileIds]);
      if (profileResult.error) errors.push(profileResult.error);
      profileRows = (profileResult.data ?? []) as ProfileRecord[];
    }
    const profileById = new Map(profileRows.map((profile) => [profile.id, profile]));

    const items: ArenaNotification[] = [];
    for (const row of friendshipRows) {
      if (row.status === 'blocked') continue;
      const incoming = row.friend_id === userId;
      const actorId = incoming ? row.user_id : row.friend_id;
      const actorName = profileById.get(actorId)?.username ?? t('community');
      const title = row.status === 'pending'
        ? incoming ? t('notificationFriendRequest') : t('notificationFriendRequestSent')
        : incoming ? t('notificationFriendAccepted') : t('notificationFriendRequestSent');
      items.push({
        id: `friend:${row.id}:${row.status}`,
        category: 'friends',
        title,
        description: `@${actorName}`,
        actorName,
        createdAt: safeDate(row.created_at, timestamp),
        href: '/social',
        action: incoming && row.status === 'pending' ? { type: 'friend', id: row.id } : undefined,
      });
    }

    for (const row of invitationRows) {
      const incoming = row.receiver_id === userId;
      const actorName = incoming ? row.sender?.username : row.receiver?.username;
      const isPastExpiry = row.status === 'pending' && Date.parse(row.expires_at) <= Date.now();
      const status = isPastExpiry ? 'expired' : row.status;
      const titleKey = status === 'pending'
        ? incoming ? 'notificationInvitationReceived' : 'notificationInvitationSent'
        : status === 'accepted'
          ? 'notificationInvitationAccepted'
          : status === 'declined'
            ? 'notificationInvitationDeclined'
            : status === 'expired'
              ? 'notificationInvitationExpired'
              : 'notificationInvitationCancelled';
      items.push({
        id: `invitation:${row.id}:${status}`,
        category: 'invitations',
        title: t(titleKey),
        description: actorName
          ? `@${actorName} · ${row.time_control}`
          : row.time_control,
        actorName: actorName ?? undefined,
        createdAt: safeDate(row.updated_at || row.created_at, timestamp),
        href: row.game_id ? `/game/${encodeURIComponent(row.game_id)}` : '/play',
        action: incoming && status === 'pending' ? { type: 'invitation', id: row.id } : undefined,
      });
    }

    for (const row of gameRows) {
      const isActive = row.status === 'in_progress' || row.status === 'waiting';
      const opponentId = row.white_player_id === userId ? row.black_player_id : row.white_player_id;
      const opponentName = opponentId ? profileById.get(opponentId)?.username : null;
      items.push({
        id: `game:${row.id}:${row.status}:${row.result}`,
        category: 'games',
        title: t('notificationGameUpdated'),
        description: `${opponentName ? `@${opponentName} · ` : ''}${isActive ? t('ongoing') : t('notificationGameFinished')}`,
        createdAt: safeDate(row.updated_at, timestamp),
        href: `/game/${encodeURIComponent(row.id)}`,
      });
    }

    for (const row of messageRows) {
      const actorName = profileById.get(row.sender_id)?.username ?? t('community');
      items.push({
        id: `message:${row.id}`,
        category: 'friends',
        title: t('notificationIncomingMessage'),
        description: `@${actorName}: ${row.body.slice(0, 100)}`,
        actorName,
        createdAt: safeDate(row.created_at, timestamp),
        href: '/social',
      });
    }

    items.sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt));
    if (requestId === refreshRequestRef.current) {
      setNotifications(items.slice(0, 100));
      setLoadError(errors.length > 0);
      if (errors.length > 0) {
        console.error('Some notification history could not be loaded:', errors);
      }
    }
    } catch (error) {
      if (requestId === refreshRequestRef.current) {
        console.error('Unable to load notification history:', error);
        setLoadError(true);
      }
    } finally {
      if (requestId === refreshRequestRef.current) setLoading(false);
    }
  }, [t, userId]);

  useEffect(() => {
    setSound(readSoundPreferences());
  }, []);

  useEffect(() => {
    if (!userId) {
      activeUserIdRef.current = null;
      setNotifications([]);
      setToasts([]);
      setRealtimeStatus('offline');
      setLastReadAt(0);
      lastReadAtRef.current = 0;
      setReadIds(new Set());
      readIdsRef.current.clear();
      seenEventIdsRef.current.clear();
      toastTimersRef.current.forEach((timer) => window.clearTimeout(timer));
      toastTimersRef.current.clear();
      return;
    }

    if (activeUserIdRef.current !== userId) {
      activeUserIdRef.current = userId;
      setNotifications([]);
      setToasts([]);
      seenEventIdsRef.current.clear();
      toastTimersRef.current.forEach((timer) => window.clearTimeout(timer));
      toastTimersRef.current.clear();
    }

    const storageKey = `${READ_STORAGE_PREFIX}${userId}`;
    const storedReadAt = Number(localStorage.getItem(storageKey));
    const storedReadIds = localStorage.getItem(`${READ_IDS_STORAGE_PREFIX}${userId}`);
    let initialReadIds = new Set<string>();
    if (storedReadIds) {
      try {
        const parsed: unknown = JSON.parse(storedReadIds);
        if (Array.isArray(parsed)) {
          initialReadIds = new Set(parsed.filter((id): id is string => typeof id === 'string'));
        }
      } catch (error) {
        console.error('Unable to read notification read markers:', error);
      }
    }
    const initialReadAt = Number.isFinite(storedReadAt) && storedReadAt > 0
      ? storedReadAt
      : Date.now();
    setReadIds(initialReadIds);
    readIdsRef.current = initialReadIds;
    setLastReadAt(initialReadAt);
    lastReadAtRef.current = initialReadAt;
    void refresh();
  }, [refresh, userId]);

  useEffect(() => {
    if (authLoading || !userId || !supabase) return;

    const client = supabase;
    const channel = client.channel(`global-notifications:${userId}`);

    const refreshAndNotify = (notification: {
      eventId: string;
      category: NotificationCategory;
      title: string;
      description: string;
      href: string;
      createdAt?: string;
    }) => {
      const createdAt = notification.createdAt ? Date.parse(notification.createdAt) : Date.now();
      if (createdAt > lastReadAtRef.current) {
        emitNotificationToast(
          notification.eventId,
          notification.category,
          notification.title,
          notification.description,
          notification.href,
        );
      }
      void refresh();
    };

    channel
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'friendships',
        filter: `friend_id=eq.${userId}`,
      }, (payload) => {
        const row = payload.new as Partial<FriendshipRecord>;
        if (row.id && row.status === 'pending' && row.user_id) {
          refreshAndNotify({
            eventId: `friend:${row.id}:pending`,
            category: 'friends',
            title: t('notificationFriendRequest'),
            description: t('notificationsFriends'),
            href: '/social',
            createdAt: row.created_at,
          });
        } else if (row.id && row.status === 'accepted') {
          void refresh();
        }
      })
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'friendships',
        filter: `user_id=eq.${userId}`,
      }, (payload) => {
        const row = payload.new as Partial<FriendshipRecord>;
        if (row.id && row.status === 'accepted') {
          refreshAndNotify({
            eventId: `friend:${row.id}:accepted`,
            category: 'friends',
            title: t('notificationFriendAccepted'),
            description: t('notificationsFriends'),
            href: '/social',
          });
        } else {
          void refresh();
        }
      })
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'game_invitations',
        filter: `receiver_id=eq.${userId}`,
      }, (payload) => {
        const row = payload.new as Partial<InvitationRecord>;
        if (row.id && row.status === 'pending') {
          refreshAndNotify({
            eventId: `invitation:${row.id}:pending`,
            category: 'invitations',
            title: t('notificationInvitationReceived'),
            description: t('notificationsInvitations'),
            href: '/play',
            createdAt: row.created_at,
          });
        } else {
          void refresh();
        }
      })
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'game_invitations',
        filter: `sender_id=eq.${userId}`,
      }, (payload) => {
        const row = payload.new as Partial<InvitationRecord>;
        if (row.id && (row.status === 'accepted' || row.status === 'declined')) {
          refreshAndNotify({
            eventId: `invitation:${row.id}:${row.status}`,
            category: 'invitations',
            title: t(row.status === 'accepted'
              ? 'notificationInvitationAccepted'
              : 'notificationInvitationDeclined'),
            description: t('notificationsInvitations'),
            href: row.game_id ? `/game/${encodeURIComponent(row.game_id)}` : '/play',
            createdAt: row.updated_at,
          });
        } else {
          void refresh();
        }
      })
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'games',
        filter: `white_player_id=eq.${userId}`,
      }, (payload) => {
        const row = payload.new as Partial<GameRecord>;
        if (row.id && (row.status !== 'in_progress' || row.result !== 'in_progress')) {
          refreshAndNotify({
            eventId: `game:${row.id}:${row.status}:${row.result}`,
            category: 'games',
            title: t('notificationGameUpdated'),
            description: t('games'),
            href: `/game/${encodeURIComponent(row.id)}`,
            createdAt: row.updated_at,
          });
        }
      })
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'games',
        filter: `black_player_id=eq.${userId}`,
      }, (payload) => {
        const row = payload.new as Partial<GameRecord>;
        if (row.id && (row.status !== 'in_progress' || row.result !== 'in_progress')) {
          refreshAndNotify({
            eventId: `game:${row.id}:${row.status}:${row.result}`,
            category: 'games',
            title: t('notificationGameUpdated'),
            description: t('games'),
            href: `/game/${encodeURIComponent(row.id)}`,
            createdAt: row.updated_at,
          });
        }
      })
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'direct_messages',
        filter: `recipient_id=eq.${userId}`,
      }, (payload) => {
        const row = payload.new as Partial<MessageRecord>;
        if (row.id) {
          refreshAndNotify({
            eventId: `message:${row.id}`,
            category: 'friends',
            title: t('notificationIncomingMessage'),
            description: t('notificationsFriends'),
            href: '/social',
            createdAt: row.created_at,
          });
        }
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          setRealtimeStatus('connected');
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          setRealtimeStatus('partial');
          console.error('Global notification realtime subscription issue:', { userId, status });
        } else {
          setRealtimeStatus('connecting');
        }
      });

    return () => {
      void client.removeChannel(channel);
      setRealtimeStatus('offline');
    };
  }, [authLoading, emitNotificationToast, refresh, t, userId]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    localStorage.setItem(SOUND_STORAGE_KEY, JSON.stringify(sound));
  }, [sound]);

  useEffect(() => () => {
    toastTimersRef.current.forEach((timer) => window.clearTimeout(timer));
    toastTimersRef.current.clear();
  }, []);

  const markAllRead = useCallback(() => {
    const readAt = Date.now();
    lastReadAtRef.current = readAt;
    setLastReadAt(readAt);
    const nextReadIds = new Set([...readIdsRef.current, ...notifications.map((notification) => notification.id)]);
    const boundedReadIds = new Set([...nextReadIds].slice(-500));
    readIdsRef.current = boundedReadIds;
    setReadIds(boundedReadIds);
    if (userId) {
      localStorage.setItem(`${READ_STORAGE_PREFIX}${userId}`, String(readAt));
      localStorage.setItem(`${READ_IDS_STORAGE_PREFIX}${userId}`, JSON.stringify([...boundedReadIds]));
    }
  }, [notifications, userId]);

  const respondToFriendRequest = useCallback(async (
    friendshipId: string,
    action: 'accept' | 'decline',
  ) => {
    if (!userId || !supabase) throw new Error(t('notificationsLoadError'));
    if (action === 'accept') {
      const { data, error } = await supabase.from('friendships')
        .update({ status: 'accepted' })
        .eq('id', friendshipId)
        .eq('friend_id', userId)
        .eq('status', 'pending')
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error(t('notificationFriendRequest'));
    } else {
      const { error } = await supabase.rpc('decline_friend_request', {
        p_friendship_id: friendshipId,
      });
      if (error) {
        if (error.code === 'PGRST202' || error.code === '42883') {
          throw new Error(t('notificationDeclineSetupNeeded'));
        }
        throw error;
      }
    }
    await refresh();
    markAllRead();
  }, [markAllRead, refresh, t, userId]);

  const respondToInvitation = useCallback(async (
    invitationId: string,
    action: 'accept' | 'decline',
  ) => {
    const response = await fetch('/api/invitations', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ invitationId, action }),
    });
    const payload: unknown = await response.json();
    if (!response.ok) {
      const message = isRecord(payload) && typeof payload.error === 'string'
        ? payload.error
        : t('notificationsLoadError');
      throw new Error(message);
    }

    const gameId = action === 'accept' && isRecord(payload) && typeof payload.gameId === 'string'
      ? payload.gameId
      : null;
    if (action === 'accept' && !gameId) {
      throw new Error(t('notificationOpenGame'));
    }
    await refresh();
    markAllRead();
    return gameId;
  }, [markAllRead, refresh, t]);

  const dismissToast = useCallback((toastId: string) => {
    const timer = toastTimersRef.current.get(toastId);
    if (timer !== undefined) window.clearTimeout(timer);
    toastTimersRef.current.delete(toastId);
    setToasts((current) => current.filter((toast) => toast.id !== toastId));
  }, []);

  const updateSound = useCallback((update: Partial<NotificationSoundPreferences>) => {
    setSound((current) => ({ ...current, ...update }));
    setSoundError(null);
  }, []);

  const updateSoundEvent = useCallback((event: SoundEvent, enabled: boolean) => {
    setSound((current) => ({ ...current, events: { ...current.events, [event]: enabled } }));
  }, []);

  const testSound = useCallback(() => playSound('system'), [playSound]);

  const unreadCount = useMemo(() => notifications.filter((notification) => {
    return !readIds.has(notification.id)
      && (notification.action !== undefined || Date.parse(notification.createdAt) > lastReadAt);
  }).length, [lastReadAt, notifications, readIds]);

  const value = useMemo<NotificationContextValue>(() => ({
    notifications,
    unreadCount,
    loading,
    loadError,
    realtimeStatus,
    toasts,
    sound,
    soundError,
    refresh,
    markAllRead,
    respondToFriendRequest,
    respondToInvitation,
    dismissToast,
    updateSound,
    updateSoundEvent,
    testSound,
  }), [
    dismissToast,
    loadError,
    loading,
    markAllRead,
    notifications,
    realtimeStatus,
    refresh,
    respondToFriendRequest,
    respondToInvitation,
    sound,
    soundError,
    testSound,
    toasts,
    unreadCount,
    updateSound,
    updateSoundEvent,
  ]);

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const context = useContext(NotificationContext);
  if (!context) throw new Error('useNotifications must be used within a NotificationProvider');
  return context;
}
