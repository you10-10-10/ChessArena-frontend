-- Apply in the Supabase SQL Editor to repair an existing installation.
-- Safe to rerun: missing columns are added once and puzzle IDs are stable.

ALTER TABLE public.games
  ADD COLUMN IF NOT EXISTS white_player_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS black_player_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS white_rating INTEGER DEFAULT 200,
  ADD COLUMN IF NOT EXISTS black_rating INTEGER DEFAULT 200,
  ADD COLUMN IF NOT EXISTS white_rating_change INTEGER,
  ADD COLUMN IF NOT EXISTS black_rating_change INTEGER,
  ADD COLUMN IF NOT EXISTS time_control TEXT NOT NULL DEFAULT '3+2',
  ADD COLUMN IF NOT EXISTS started_at TIMESTAMPTZ DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS ended_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS pgn TEXT,
  ADD COLUMN IF NOT EXISTS moves JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS fen TEXT DEFAULT 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

ALTER TABLE public.games
  ALTER COLUMN white_rating SET DEFAULT 200,
  ALTER COLUMN black_rating SET DEFAULT 200;

WITH missing_profiles AS (
  SELECT
    u.id,
    NULLIF(BTRIM(u.raw_user_meta_data->>'username'), '') AS requested_username,
    NULLIF(BTRIM(u.raw_user_meta_data->>'full_name'), '') AS full_name
  FROM auth.users AS u
  WHERE NOT EXISTS (
    SELECT 1 FROM public.profiles AS p WHERE p.id = u.id
  )
),
username_candidates AS (
  SELECT
    id,
    requested_username,
    full_name,
    COUNT(*) OVER (PARTITION BY requested_username) AS username_count
  FROM missing_profiles
)
INSERT INTO public.profiles (id, username, full_name, rating, preferences)
SELECT
  candidate.id,
  CASE
    WHEN candidate.requested_username IS NOT NULL
      AND LENGTH(candidate.requested_username) >= 3
      AND candidate.username_count = 1
      AND NOT EXISTS (
        SELECT 1
        FROM public.profiles AS existing
        WHERE existing.username = candidate.requested_username
      )
      THEN candidate.requested_username
    ELSE 'player_' || REPLACE(candidate.id::TEXT, '-', '')
  END,
  COALESCE(candidate.full_name, 'Chess Player'),
  200,
  '{"boardTheme": "dark", "pieceTheme": "standard", "soundEnabled": true}'::jsonb
FROM username_candidates AS candidate
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.user_preferences (user_id, preferences)
SELECT
  p.id,
  '{"boardTheme": "dark", "pieceTheme": "standard", "soundEnabled": true}'::jsonb
FROM public.profiles AS p
ON CONFLICT (user_id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.clubs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT,
  owner_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  visibility TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'private')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (char_length(name) BETWEEN 3 AND 40),
  CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);

CREATE TABLE IF NOT EXISTS public.club_members (
  club_id UUID NOT NULL REFERENCES public.clubs(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'moderator', 'member')),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (club_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.direct_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  recipient_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK (char_length(BTRIM(body)) BETWEEN 1 AND 2000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  read_at TIMESTAMPTZ,
  CHECK (sender_id <> recipient_id)
);

ALTER TABLE public.tournaments
  ADD COLUMN IF NOT EXISTS club_id UUID REFERENCES public.clubs(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS is_rated BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_club_members_user ON public.club_members(user_id, club_id);
CREATE INDEX IF NOT EXISTS idx_tournaments_club_start ON public.tournaments(club_id, start_date);
CREATE UNIQUE INDEX IF NOT EXISTS idx_clubs_slug_lower ON public.clubs(LOWER(slug));
CREATE INDEX IF NOT EXISTS idx_direct_messages_conversation
  ON public.direct_messages(sender_id, recipient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_direct_messages_inbox
  ON public.direct_messages(recipient_id, created_at DESC)
  WHERE read_at IS NULL;

ALTER TABLE public.clubs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.club_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.direct_messages ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public clubs read" ON public.clubs;
DROP POLICY IF EXISTS "Club memberships read" ON public.club_members;
DROP POLICY IF EXISTS "Friends read direct messages" ON public.direct_messages;
CREATE POLICY "Public clubs read" ON public.clubs FOR SELECT USING (visibility = 'public');
CREATE POLICY "Club memberships read" ON public.club_members FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM public.clubs
    WHERE clubs.id = club_members.club_id AND clubs.visibility = 'public'
  ));
REVOKE ALL ON public.clubs, public.club_members FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.clubs, public.club_members TO anon, authenticated;
CREATE POLICY "Friends read direct messages" ON public.direct_messages FOR SELECT
  USING (
    auth.uid() IN (sender_id, recipient_id)
    AND EXISTS (
      SELECT 1
      FROM public.friendships AS friendship
      WHERE friendship.status = 'accepted'
        AND (
          (friendship.user_id = direct_messages.sender_id AND friendship.friend_id = direct_messages.recipient_id)
          OR
          (friendship.user_id = direct_messages.recipient_id AND friendship.friend_id = direct_messages.sender_id)
        )
    )
    AND NOT EXISTS (
      SELECT 1
      FROM public.friendships AS blocked
      WHERE blocked.status = 'blocked'
        AND (
          (blocked.user_id = direct_messages.sender_id AND blocked.friend_id = direct_messages.recipient_id)
          OR
          (blocked.user_id = direct_messages.recipient_id AND blocked.friend_id = direct_messages.sender_id)
        )
    )
  );
REVOKE ALL ON public.direct_messages FROM PUBLIC, anon, authenticated;
GRANT SELECT (id, sender_id, recipient_id, body, created_at, read_at)
  ON public.direct_messages TO authenticated;

CREATE OR REPLACE FUNCTION public.send_direct_message(p_recipient_id UUID, p_body TEXT)
RETURNS public.direct_messages
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  requesting_user UUID := auth.uid();
  created_message public.direct_messages%ROWTYPE;
BEGIN
  IF requesting_user IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF p_recipient_id IS NULL OR p_recipient_id = requesting_user THEN
    RAISE EXCEPTION 'Choose a friend to message';
  END IF;
  IF p_body IS NULL OR char_length(BTRIM(p_body)) NOT BETWEEN 1 AND 2000 THEN
    RAISE EXCEPTION 'Message must contain between 1 and 2000 characters';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.friendships AS friendship
    WHERE friendship.status = 'accepted'
      AND (
        (friendship.user_id = requesting_user AND friendship.friend_id = p_recipient_id)
        OR
        (friendship.user_id = p_recipient_id AND friendship.friend_id = requesting_user)
      )
  ) OR EXISTS (
    SELECT 1 FROM public.friendships AS blocked
    WHERE blocked.status = 'blocked'
      AND (
        (blocked.user_id = requesting_user AND blocked.friend_id = p_recipient_id)
        OR
        (blocked.user_id = p_recipient_id AND blocked.friend_id = requesting_user)
      )
  ) THEN
    RAISE EXCEPTION 'Messages are available between accepted friends only';
  END IF;
  INSERT INTO public.direct_messages (sender_id, recipient_id, body)
  VALUES (requesting_user, p_recipient_id, BTRIM(p_body))
  RETURNING * INTO created_message;
  RETURN created_message;
END;
$$;

CREATE OR REPLACE FUNCTION public.mark_direct_messages_read(p_sender_id UUID)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  requesting_user UUID := auth.uid();
  updated_count INTEGER;
BEGIN
  IF requesting_user IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.friendships AS friendship
    WHERE friendship.status = 'accepted'
      AND (
        (friendship.user_id = requesting_user AND friendship.friend_id = p_sender_id)
        OR
        (friendship.user_id = p_sender_id AND friendship.friend_id = requesting_user)
      )
  ) OR EXISTS (
    SELECT 1 FROM public.friendships AS blocked
    WHERE blocked.status = 'blocked'
      AND (
        (blocked.user_id = requesting_user AND blocked.friend_id = p_sender_id)
        OR
        (blocked.user_id = p_sender_id AND blocked.friend_id = requesting_user)
      )
  ) THEN
    RAISE EXCEPTION 'Messages are available between accepted friends only';
  END IF;
  UPDATE public.direct_messages
  SET read_at = NOW()
  WHERE sender_id = p_sender_id AND recipient_id = requesting_user AND read_at IS NULL;
  GET DIAGNOSTICS updated_count = ROW_COUNT;
  RETURN updated_count;
END;
$$;

REVOKE ALL ON FUNCTION public.send_direct_message(UUID, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.mark_direct_messages_read(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.send_direct_message(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_direct_messages_read(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.create_club(p_name TEXT, p_slug TEXT, p_description TEXT DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  requesting_user UUID := auth.uid();
  created_club_id UUID;
BEGIN
  IF requesting_user IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF p_name IS NULL OR char_length(BTRIM(p_name)) NOT BETWEEN 3 AND 40 THEN
    RAISE EXCEPTION 'Club name must be between 3 and 40 characters';
  END IF;
  IF p_slug IS NULL OR p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' OR char_length(p_slug) > 48 THEN
    RAISE EXCEPTION 'Club address is invalid';
  END IF;
  IF p_description IS NOT NULL AND char_length(p_description) > 500 THEN
    RAISE EXCEPTION 'Club description is too long';
  END IF;
  INSERT INTO public.clubs (name, slug, description, owner_id)
  VALUES (BTRIM(p_name), p_slug, NULLIF(BTRIM(p_description), ''), requesting_user)
  RETURNING id INTO created_club_id;
  INSERT INTO public.club_members (club_id, user_id, role)
  VALUES (created_club_id, requesting_user, 'owner');
  RETURN jsonb_build_object('id', created_club_id, 'slug', p_slug);
END;
$$;

CREATE OR REPLACE FUNCTION public.join_club(p_club_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  requesting_user UUID := auth.uid();
  selected_club public.clubs%ROWTYPE;
  inserted_count INTEGER;
BEGIN
  IF requesting_user IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  SELECT * INTO selected_club FROM public.clubs WHERE id = p_club_id FOR UPDATE;
  IF NOT FOUND OR selected_club.visibility <> 'public' THEN RAISE EXCEPTION 'Public club not found'; END IF;
  INSERT INTO public.club_members (club_id, user_id, role)
  VALUES (p_club_id, requesting_user, 'member')
  ON CONFLICT (club_id, user_id) DO NOTHING;
  GET DIAGNOSTICS inserted_count = ROW_COUNT;
  RETURN jsonb_build_object('status', CASE WHEN inserted_count = 0 THEN 'already_member' ELSE 'joined' END);
END;
$$;

CREATE OR REPLACE FUNCTION public.leave_club(p_club_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  requesting_user UUID := auth.uid();
  deleted_count INTEGER;
BEGIN
  IF requesting_user IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  DELETE FROM public.club_members
  WHERE club_id = p_club_id AND user_id = requesting_user AND role <> 'owner';
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  IF deleted_count = 0 THEN
    IF EXISTS (SELECT 1 FROM public.club_members WHERE club_id = p_club_id AND user_id = requesting_user AND role = 'owner') THEN
      RAISE EXCEPTION 'The club owner cannot leave without transferring ownership';
    END IF;
    RETURN jsonb_build_object('status', 'not_a_member');
  END IF;
  RETURN jsonb_build_object('status', 'left');
END;
$$;

CREATE OR REPLACE FUNCTION public.create_tournament(
  p_name TEXT,
  p_description TEXT,
  p_format TEXT,
  p_time_control TEXT,
  p_start_date TIMESTAMPTZ,
  p_max_participants INTEGER,
  p_club_id UUID DEFAULT NULL,
  p_is_rated BOOLEAN DEFAULT FALSE
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  requesting_user UUID := auth.uid();
  created_tournament_id UUID;
BEGIN
  IF requesting_user IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF p_name IS NULL OR char_length(BTRIM(p_name)) NOT BETWEEN 3 AND 80 THEN
    RAISE EXCEPTION 'Tournament name must be between 3 and 80 characters';
  END IF;
  IF p_description IS NOT NULL AND char_length(p_description) > 1000 THEN
    RAISE EXCEPTION 'Tournament description is too long';
  END IF;
  IF p_format NOT IN ('arena', 'swiss', 'knockout', 'round_robin') THEN
    RAISE EXCEPTION 'Unsupported tournament format';
  END IF;
  IF p_time_control NOT IN ('1+0', '3+0', '3+2', '5+0', '10+0', '10+5', '15+10') THEN
    RAISE EXCEPTION 'Unsupported time control';
  END IF;
  IF p_start_date IS NULL OR p_start_date < NOW() + INTERVAL '5 minutes' THEN
    RAISE EXCEPTION 'Tournament must start at least five minutes from now';
  END IF;
  IF p_max_participants IS NULL OR p_max_participants NOT BETWEEN 2 AND 512 THEN
    RAISE EXCEPTION 'Participant limit must be between 2 and 512';
  END IF;
  IF p_club_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.club_members
    WHERE club_id = p_club_id AND user_id = requesting_user AND role IN ('owner', 'admin', 'moderator')
  ) THEN
    RAISE EXCEPTION 'Only club organizers can create a club tournament';
  END IF;
  INSERT INTO public.tournaments (
    name, description, organizer_id, format, status, time_control, start_date,
    max_participants, club_id, is_rated
  )
  VALUES (
    BTRIM(p_name), NULLIF(BTRIM(p_description), ''), requesting_user, p_format,
    'upcoming', p_time_control, p_start_date, p_max_participants, p_club_id,
    COALESCE(p_is_rated, FALSE)
  )
  RETURNING id INTO created_tournament_id;
  RETURN created_tournament_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_club(TEXT, TEXT, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.join_club(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.leave_club(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.create_tournament(TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ, INTEGER, UUID, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_club(TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.join_club(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.leave_club(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_tournament(TEXT, TEXT, TEXT, TEXT, TIMESTAMPTZ, INTEGER, UUID, BOOLEAN) TO authenticated;

INSERT INTO public.puzzles (id, fen, solution_moves, rating, category, difficulty)
VALUES
  (
    '00000000-0000-4000-8000-000000000001',
    '7k/8/5KQ1/8/8/8/8/8 w - - 0 1',
    '["Qg7#"]'::jsonb,
    800,
    'Checkmate',
    'Beginner'
  ),
  (
    '00000000-0000-4000-8000-000000000002',
    '6k1/5ppp/8/8/8/5Q2/5PPP/6K1 w - - 0 1',
    '["Qa8#"]'::jsonb,
    900,
    'Checkmate',
    'Beginner'
  )
ON CONFLICT (id) DO NOTHING;
