'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Check,
  LoaderCircle,
  MessageCircle,
  MessagesSquare,
  Search,
  Send,
  Smile,
  Target,
  UserPlus,
  UsersRound,
  X,
} from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase/client';
import { getErrorMessage } from '@/lib/utils';

interface Friendship {
  id: string;
  user_id: string;
  friend_id: string;
  status: 'pending' | 'accepted' | 'blocked';
}

interface Player {
  id: string;
  username: string;
  rating: number;
}

interface FriendRow extends Player {
  relationshipId: string;
  relationshipStatus: Friendship['status'];
  canAccept: boolean;
}

interface DirectMessage {
  id: string;
  sender_id: string;
  recipient_id: string;
  body: string;
  created_at: string;
  read_at: string | null;
}

const CHAT_EMOJIS = ['😀', '😄', '😂', '🥰', '👏', '🔥', '🙌', '❤️', '🤔', '😮', '♟️', '😭'];

function getChatError(error: unknown, fallback: string): string {
  const message = getErrorMessage(error, fallback);
  if (/direct_messages|send_direct_message|mark_direct_messages_read|schema cache/i.test(message)) {
    return 'Private chat needs the latest database update. Apply sql/fix_matchmaking_and_seed_puzzles.sql in your Supabase SQL Editor.';
  }
  return message;
}

export default function SocialPage() {
  const { user } = useAuth();
  const userId = user?.id;
  const [friends, setFriends] = useState<FriendRow[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Player[]>([]);
  const [loading, setLoading] = useState(false);
  const [searching, setSearching] = useState(false);
  const [actionId, setActionId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedFriendId, setSelectedFriendId] = useState<string | null>(null);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [messageDraft, setMessageDraft] = useState('');
  const [chatError, setChatError] = useState<string | null>(null);
  const [chatLoading, setChatLoading] = useState(false);
  const [sendingMessage, setSendingMessage] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);

  const loadFriends = useCallback(async () => {
    if (!userId || !supabase) {
      setFriends([]);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const { data: relationships, error: relationError } = await supabase
        .from('friendships')
        .select('id, user_id, friend_id, status')
        .or(`user_id.eq.${userId},friend_id.eq.${userId}`);
      if (relationError) throw relationError;

      const rows = (relationships ?? []) as Friendship[];
      const playerIds = [...new Set(rows.map((row) => row.user_id === userId ? row.friend_id : row.user_id))];
      if (playerIds.length === 0) {
        setFriends([]);
        return;
      }

      const { data: players, error: playerError } = await supabase
        .from('profiles')
        .select('id, username, rating')
        .in('id', playerIds);
      if (playerError) throw playerError;

      const byId = new Map((players ?? []).map((player) => [player.id, player as Player]));
      setFriends(rows.flatMap((row) => {
        const playerId = row.user_id === userId ? row.friend_id : row.user_id;
        const player = byId.get(playerId);
        if (!player || row.status === 'blocked') return [];
        return [{
          ...player,
          relationshipId: row.id,
          relationshipStatus: row.status,
          canAccept: row.status === 'pending' && row.friend_id === userId,
        }];
      }));
    } catch (loadError) {
      console.error('Unable to load friend relationships:', loadError);
      setError(loadError instanceof Error ? loadError.message : 'Unable to load friends.');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void loadFriends();
  }, [loadFriends]);

  const selectedFriend = friends.find(
    (friend) => friend.id === selectedFriendId && friend.relationshipStatus === 'accepted',
  );

  const refreshConversation = useCallback(async (friendId: string, isActive: () => boolean = () => true) => {
    if (!userId || !supabase) return;
    try {
      const { data, error: messagesError } = await supabase
        .from('direct_messages')
        .select('id, sender_id, recipient_id, body, created_at, read_at')
        .or(`and(sender_id.eq.${userId},recipient_id.eq.${friendId}),and(sender_id.eq.${friendId},recipient_id.eq.${userId})`)
        .order('created_at', { ascending: false })
        .limit(100);
      if (messagesError) throw messagesError;
      if (!isActive()) return;

      setMessages(((data ?? []) as DirectMessage[]).reverse());
      setChatError(null);
      const { error: readError } = await supabase.rpc('mark_direct_messages_read', {
        p_sender_id: friendId,
      });
      if (readError) throw readError;
    } catch (loadError) {
      if (!isActive()) return;
      console.error('Unable to load private messages:', loadError);
      setChatError(getChatError(loadError, 'Unable to load this conversation.'));
    }
  }, [userId]);

  useEffect(() => {
    if (!selectedFriend || !userId || !supabase) {
      setMessages([]);
      setChatLoading(false);
      setChatError(null);
      return;
    }

    let active = true;
    const refresh = () => refreshConversation(selectedFriend.id, () => active);
    setMessages([]);
    setChatLoading(true);
    void refresh().finally(() => {
      if (active) setChatLoading(false);
    });
    const intervalId = window.setInterval(() => void refresh(), 5000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [refreshConversation, selectedFriend, userId]);

  const handleSendMessage = async (event: FormEvent) => {
    event.preventDefault();
    const body = messageDraft.trim();
    if (!user || !supabase || !selectedFriend || !body || sendingMessage) return;

    setSendingMessage(true);
    setChatError(null);
    try {
      const { error: sendError } = await supabase.rpc('send_direct_message', {
        p_recipient_id: selectedFriend.id,
        p_body: body,
      });
      if (sendError) throw sendError;
      setMessageDraft('');
      await refreshConversation(selectedFriend.id);
    } catch (sendError) {
      console.error('Unable to send private message:', sendError);
      setChatError(getChatError(sendError, 'Unable to send this message.'));
    } finally {
      setSendingMessage(false);
    }
  };

  const handleSearch = async (event: FormEvent) => {
    event.preventDefault();
    const query = searchQuery.trim();
    setError(null);
    setSearchResults([]);
    if (!user) {
      setError('Sign in to find players.');
      return;
    }
    if (!supabase) {
      setError('Player search is unavailable because the database is not configured.');
      return;
    }
    if (!/^[a-zA-Z0-9_]{3,20}$/.test(query)) {
      setError('Enter a username containing 3–20 letters, numbers, or underscores.');
      return;
    }

    setSearching(true);
    try {
      const { data, error: searchError } = await supabase
        .from('profiles')
        .select('id, username, rating')
        .ilike('username', `${query}%`)
        .neq('id', user.id)
        .limit(10);
      if (searchError) throw searchError;
      setSearchResults((data ?? []) as Player[]);
    } catch (searchError) {
      console.error('Player search failed:', searchError);
      setError(searchError instanceof Error ? searchError.message : 'Player search failed.');
    } finally {
      setSearching(false);
    }
  };

  const handleAddFriend = async (player: Player) => {
    if (!user || !supabase) return;
    setActionId(player.id);
    setError(null);
    try {
      const { error: insertError } = await supabase
        .from('friendships')
        .insert({ user_id: user.id, friend_id: player.id, status: 'pending' });
      if (insertError) throw insertError;
      setSearchResults((current) => current.filter((result) => result.id !== player.id));
      await loadFriends();
    } catch (actionError) {
      console.error('Friend request failed:', actionError);
      setError(actionError instanceof Error ? actionError.message : 'Unable to send friend request.');
    } finally {
      setActionId(null);
    }
  };

  const handleAccept = async (friend: FriendRow) => {
    if (!supabase) return;
    setActionId(friend.relationshipId);
    setError(null);
    try {
      const { error: updateError } = await supabase
        .from('friendships')
        .update({ status: 'accepted' })
        .eq('id', friend.relationshipId);
      if (updateError) throw updateError;
      await loadFriends();
    } catch (actionError) {
      console.error('Accepting friend request failed:', actionError);
      setError(actionError instanceof Error ? actionError.message : 'Unable to accept friend request.');
    } finally {
      setActionId(null);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 text-text-primary">
      <header className="mb-8">
        <h1 className="flex items-center gap-3 text-3xl font-bold md:text-4xl">
          <MessagesSquare className="h-7 w-7 text-accent-light" aria-hidden="true" />
          Community
        </h1>
        <p className="mt-1 text-text-secondary">Find players and manage friend requests.</p>
      </header>

      {!user && (
        <div className="mb-6 rounded-xl bg-background-secondary p-5">
          Sign in to search for players and manage friendships.{' '}
          <Link href="/auth/login" className="text-accent hover:underline">Sign in</Link>
        </div>
      )}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-accent/20 bg-background-secondary p-5">
        <div>
          <h2 className="flex items-center gap-2 font-semibold">
            <UsersRound className="h-4 w-4 text-accent-light" aria-hidden="true" />
            Find your chess club
          </h2>
          <p className="mt-1 text-sm text-text-secondary">Join a community, meet local players, and organize club events.</p>
        </div>
        <Link href="/clubs" className="arena-button-primary">
          <UsersRound className="h-4 w-4" aria-hidden="true" />
          Explore clubs
        </Link>
      </div>
      {error && <div role="alert" className="mb-5 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-red-300">{error}</div>}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-text-secondary/10 bg-background-secondary p-6">
          <h2 className="mb-4 flex items-center gap-2 text-xl font-bold">
            <UsersRound className="h-5 w-5 text-accent-light" aria-hidden="true" />
            Friends and requests
          </h2>
          {loading ? (
            <p role="status" className="flex items-center gap-2 text-sm text-text-secondary">
              <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
              Loading relationships…
            </p>
          ) : friends.length === 0 ? (
            <p className="text-sm text-text-secondary">No accepted friends or pending requests.</p>
          ) : (
            <ul className="space-y-3">
              {friends.map((friend) => (
                <li key={friend.relationshipId} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-background-tertiary p-4">
                  <div>
                    <Link href={`/profile/${encodeURIComponent(friend.username)}`} className="font-semibold hover:text-accent">
                      {friend.username}
                    </Link>
                    <p className="text-xs text-text-secondary">
                      <Target className="me-1 inline h-3.5 w-3.5" aria-hidden="true" />
                      Rating {friend.rating} · {friend.relationshipStatus === 'accepted' ? 'Friend' : friend.canAccept ? 'Incoming request' : 'Request sent'}
                    </p>
                  </div>
                  {friend.canAccept && (
                    <button
                      onClick={() => void handleAccept(friend)}
                      disabled={actionId === friend.relationshipId}
                      className="arena-button-primary min-h-11 px-3 py-2 text-xs"
                    >
                      {actionId === friend.relationshipId
                        ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                        : <Check className="h-4 w-4" aria-hidden="true" />}
                      {actionId === friend.relationshipId ? 'Accepting…' : 'Accept'}
                    </button>
                  )}
                  {friend.relationshipStatus === 'accepted' && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedFriendId(friend.id);
                        setChatError(null);
                      }}
                      aria-pressed={selectedFriendId === friend.id}
                      className="arena-button-secondary min-h-11 px-3 py-2 text-xs"
                    >
                      <MessageCircle className="h-4 w-4 text-accent" aria-hidden="true" />
                      {selectedFriendId === friend.id ? 'Chat open' : 'Message'}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-text-secondary/10 bg-background-secondary p-6">
          <h2 className="mb-4 flex items-center gap-2 text-xl font-bold">
            <Search className="h-5 w-5 text-accent-light" aria-hidden="true" />
            Find players
          </h2>
          <form onSubmit={(event) => void handleSearch(event)} className="flex gap-2">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" aria-hidden="true" />
              <input
                type="search"
                aria-label="Search usernames"
                placeholder="Search username"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                minLength={3}
                maxLength={20}
                className="arena-field min-w-0 py-2.5 ps-10"
              />
            </div>
            <button
              type="submit"
              disabled={searching || !user}
              className="arena-button-primary px-3 sm:px-4"
            >
              {searching
                ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                : <Search className="h-4 w-4" aria-hidden="true" />}
              {searching ? 'Searching…' : 'Search'}
            </button>
          </form>

          {searchResults.length > 0 && (
            <ul className="mt-4 divide-y divide-text-secondary/10">
              {searchResults.map((player) => (
                <li key={player.id} className="flex items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-medium">{player.username}</p>
                    <p className="text-xs text-text-secondary">Rating {player.rating}</p>
                  </div>
                  <button
                    onClick={() => void handleAddFriend(player)}
                    disabled={actionId === player.id}
                    className="arena-button-secondary min-h-11 px-3 py-2 text-xs"
                  >
                    {actionId === player.id
                      ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                      : <UserPlus className="h-4 w-4 text-accent" aria-hidden="true" />}
                    {actionId === player.id ? 'Sending…' : 'Add friend'}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {searching === false && searchQuery.length > 0 && searchResults.length === 0 && !error && (
            <p className="mt-4 text-sm text-text-secondary">No matching players found.</p>
          )}
        </section>
      </div>

      {selectedFriend && (
        <section className="mt-6 rounded-xl border border-text-secondary/10 bg-background-secondary p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-xl font-bold">
                <MessageCircle className="h-5 w-5 text-accent-light" aria-hidden="true" />
                Chat with {selectedFriend.username}
              </h2>
              <p className="mt-1 text-xs text-text-secondary">Private messages refresh automatically every 5 seconds.</p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedFriendId(null)}
              className="arena-button-secondary min-h-11 px-3 py-2 text-xs"
            >
              <X className="h-4 w-4" aria-hidden="true" />
              Close chat
            </button>
          </div>

          {chatError && <p role="alert" className="mb-4 rounded-lg bg-red-500/10 p-3 text-sm text-red-300">{chatError}</p>}
          <div
            aria-label={`Messages with ${selectedFriend.username}`}
            aria-live="polite"
            className="mb-4 flex max-h-96 min-h-32 flex-col gap-3 overflow-y-auto rounded-lg bg-background-tertiary p-4"
          >
            {chatLoading ? (
              <p role="status" className="text-sm text-text-secondary">Loading messages…</p>
            ) : messages.length === 0 ? (
              <p className="m-auto text-sm text-text-secondary">No messages yet. Say hello!</p>
            ) : messages.map((message) => {
              const isOwnMessage = message.sender_id === user?.id;
              return (
                <article
                  key={message.id}
                  className={`max-w-[85%] rounded-xl px-4 py-2 ${isOwnMessage ? 'ml-auto bg-accent text-white' : 'mr-auto bg-background-secondary'}`}
                >
                  <p className="whitespace-pre-wrap break-words">{message.body}</p>
                  <p className={`mt-1 text-right text-[11px] ${isOwnMessage ? 'text-white/70' : 'text-text-secondary'}`}>
                    {new Date(message.created_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
                    {isOwnMessage && message.read_at ? ' · Read' : ''}
                  </p>
                </article>
              );
            })}
          </div>

          <form onSubmit={(event) => void handleSendMessage(event)} className="space-y-3">
            <label htmlFor="private-message" className="sr-only">Write a message</label>
            <textarea
              id="private-message"
              value={messageDraft}
              onChange={(event) => setMessageDraft(event.target.value)}
              maxLength={2000}
              rows={3}
              placeholder="Write a message… (Shift+Enter for a new line)"
              className="w-full resize-y rounded-lg border border-text-secondary/20 bg-background-tertiary px-4 py-3 text-text-primary"
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  aria-label="Toggle emoji picker"
                  aria-expanded={showEmojiPicker}
                  onClick={() => setShowEmojiPicker((current) => !current)}
                  className="arena-button-secondary min-h-11 px-3 py-2 text-xs"
                >
                  <Smile className="me-1.5 inline h-4 w-4" aria-hidden="true" />
                  {showEmojiPicker ? 'Hide emojis' : 'Add emoji'}
                </button>
                <span className="text-xs text-text-secondary">{messageDraft.length}/2000</span>
              </div>
              <button
                type="submit"
                disabled={sendingMessage || !messageDraft.trim()}
                className="arena-button-primary"
              >
                {sendingMessage
                  ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                  : <Send className="h-4 w-4" aria-hidden="true" />}
                {sendingMessage ? 'Sending…' : 'Send message'}
              </button>
            </div>
            {showEmojiPicker && (
              <div aria-label="Choose an emoji" className="flex flex-wrap gap-2 rounded-lg border border-text-secondary/10 p-3">
                {CHAT_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    aria-label={`Add ${emoji} emoji`}
                    onClick={() => setMessageDraft((current) => `${current}${emoji}`)}
                    className="rounded-md p-2 text-xl hover:bg-background-tertiary"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            )}
          </form>
        </section>
      )}
    </div>
  );
}
