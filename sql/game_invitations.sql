-- Game Invitations schema migration for ChessArena
-- Supports inviting registered users by username with status tracking, expiration, and real-time multiplayer coordination.

CREATE TABLE IF NOT EXISTS game_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  receiver_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  game_mode TEXT NOT NULL DEFAULT 'standard' CHECK (game_mode IN ('standard', 'rapid', 'blitz', 'custom')),
  time_control TEXT NOT NULL DEFAULT '3+2',
  selected_color TEXT NOT NULL DEFAULT 'random' CHECK (selected_color IN ('white', 'black', 'random')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'expired', 'cancelled')),
  game_id UUID REFERENCES games(id) ON DELETE SET NULL,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '10 minutes'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (sender_id <> receiver_id)
);

CREATE INDEX IF NOT EXISTS idx_game_invitations_receiver_pending
  ON game_invitations(receiver_id, created_at DESC)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_game_invitations_sender_pending
  ON game_invitations(sender_id, created_at DESC)
  WHERE status = 'pending';

ALTER TABLE game_invitations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Involved users read game invitations" ON game_invitations;
CREATE POLICY "Involved users read game invitations" ON game_invitations FOR SELECT
  USING (auth.uid() = sender_id OR auth.uid() = receiver_id);

REVOKE ALL ON game_invitations FROM PUBLIC, anon, authenticated;
GRANT SELECT (id, sender_id, receiver_id, game_mode, time_control, selected_color, status, game_id, expires_at, created_at, updated_at)
  ON game_invitations TO authenticated;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'game_invitations'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.game_invitations;
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'games'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.games;
    END IF;
  END IF;
END;
$$;

-- Function: Send Game Invitation by Username
CREATE OR REPLACE FUNCTION public.send_game_invitation(
  p_recipient_username TEXT,
  p_game_mode TEXT DEFAULT 'standard',
  p_time_control TEXT DEFAULT '3+2',
  p_selected_color TEXT DEFAULT 'random'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  requesting_user UUID := auth.uid();
  target_user UUID;
  created_invitation_id UUID;
  existing_pending_id UUID;
BEGIN
  IF requesting_user IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = requesting_user
  ) THEN
    RAISE EXCEPTION 'Your player profile is missing. Apply sql/fix_matchmaking_and_seed_puzzles.sql to sync existing accounts.'
      USING ERRCODE = '55000';
  END IF;

  IF p_recipient_username IS NULL OR BTRIM(p_recipient_username) = '' THEN
    RAISE EXCEPTION 'Enter a valid username to invite';
  END IF;

  SELECT id INTO target_user
  FROM public.profiles
  WHERE lower(username) = lower(BTRIM(p_recipient_username));

  IF target_user IS NULL THEN
    RAISE EXCEPTION 'Player not found';
  END IF;

  IF target_user = requesting_user THEN
    RAISE EXCEPTION 'You cannot invite yourself';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(
    'chessarena-invitation:'
    || LEAST(requesting_user::TEXT, target_user::TEXT)
    || ':'
    || GREATEST(requesting_user::TEXT, target_user::TEXT)
  ));

  IF p_game_mode IS NULL OR p_game_mode NOT IN ('standard', 'rapid', 'blitz', 'custom') THEN
    RAISE EXCEPTION 'Invalid game mode';
  END IF;

  IF p_time_control IS NULL OR p_time_control NOT IN ('1+0', '3+0', '3+2', '5+0', '10+0', '10+5', '15+10') THEN
    RAISE EXCEPTION 'Invalid time control';
  END IF;

  IF p_selected_color IS NULL OR p_selected_color NOT IN ('white', 'black', 'random') THEN
    RAISE EXCEPTION 'Invalid color choice';
  END IF;

  -- Expire stale invitations for this pair before checking for duplicates.
  UPDATE public.game_invitations
  SET status = 'expired', updated_at = NOW()
  WHERE status = 'pending'
    AND expires_at <= NOW()
    AND (
      (sender_id = requesting_user AND receiver_id = target_user)
      OR
      (sender_id = target_user AND receiver_id = requesting_user)
    );

  -- Prevent duplicate pending invitation between same sender & receiver
  SELECT id INTO existing_pending_id
  FROM public.game_invitations
  WHERE status = 'pending'
    AND (
      (sender_id = requesting_user AND receiver_id = target_user)
      OR
      (sender_id = target_user AND receiver_id = requesting_user)
    )
  LIMIT 1;

  IF existing_pending_id IS NOT NULL THEN
    RAISE EXCEPTION 'An active invitation already exists between you and this player';
  END IF;

  INSERT INTO public.game_invitations (
    sender_id, receiver_id, game_mode, time_control, selected_color, status, expires_at
  )
  VALUES (
    requesting_user, target_user, p_game_mode, p_time_control, p_selected_color, 'pending', NOW() + INTERVAL '10 minutes'
  )
  RETURNING id INTO created_invitation_id;

  RETURN jsonb_build_object(
    'status', 'invited',
    'invitationId', created_invitation_id
  );
END;
$$;

-- Function: Respond to Game Invitation (Accept / Decline / Cancel)
CREATE OR REPLACE FUNCTION public.respond_game_invitation(
  p_invitation_id UUID,
  p_action TEXT -- 'accept', 'decline', 'cancel'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  requesting_user UUID := auth.uid();
  invitation public.game_invitations%ROWTYPE;
  white_id UUID;
  black_id UUID;
  white_rating_val INTEGER;
  black_rating_val INTEGER;
  new_game_id UUID;
BEGIN
  IF requesting_user IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_action IS NULL OR p_action NOT IN ('accept', 'decline', 'cancel') THEN
    RAISE EXCEPTION 'Invalid action';
  END IF;

  SELECT * INTO invitation
  FROM public.game_invitations
  WHERE id = p_invitation_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invitation not found';
  END IF;

  IF invitation.status = 'accepted'
    AND p_action = 'accept'
    AND invitation.receiver_id = requesting_user
    AND invitation.game_id IS NOT NULL THEN
    RETURN jsonb_build_object('status', 'accepted', 'gameId', invitation.game_id);
  END IF;

  IF p_action = 'cancel' AND invitation.sender_id <> requesting_user THEN
    RAISE EXCEPTION 'Only the sender can cancel this invitation' USING ERRCODE = '42501';
  END IF;
  IF p_action IN ('accept', 'decline') AND invitation.receiver_id <> requesting_user THEN
    RAISE EXCEPTION 'Only the recipient can respond to this invitation' USING ERRCODE = '42501';
  END IF;

  IF invitation.status <> 'pending' THEN
    RAISE EXCEPTION 'Invitation is no longer pending';
  END IF;

  IF invitation.expires_at <= NOW() THEN
    UPDATE public.game_invitations
    SET status = 'expired', updated_at = NOW()
    WHERE id = p_invitation_id;
    RETURN jsonb_build_object('status', 'expired');
  END IF;

  IF p_action = 'cancel' THEN
    IF invitation.sender_id <> requesting_user THEN
      RAISE EXCEPTION 'Only the sender can cancel this invitation';
    END IF;
    UPDATE public.game_invitations
    SET status = 'cancelled', updated_at = NOW()
    WHERE id = p_invitation_id;
    RETURN jsonb_build_object('status', 'cancelled');
  END IF;

  IF p_action = 'decline' THEN
    IF invitation.receiver_id <> requesting_user THEN
      RAISE EXCEPTION 'Only the recipient can decline this invitation';
    END IF;
    UPDATE public.game_invitations
    SET status = 'declined', updated_at = NOW()
    WHERE id = p_invitation_id;
    RETURN jsonb_build_object('status', 'declined');
  END IF;

  -- Accept action
  IF invitation.receiver_id <> requesting_user THEN
    RAISE EXCEPTION 'Only the recipient can accept this invitation' USING ERRCODE = '42501';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('chessarena-matchmaking'));
  IF EXISTS (
    SELECT 1
    FROM public.games
    WHERE status = 'in_progress'
      AND result = 'in_progress'
      AND (
        white_player_id IN (invitation.sender_id, invitation.receiver_id)
        OR black_player_id IN (invitation.sender_id, invitation.receiver_id)
      )
  ) THEN
    RAISE EXCEPTION 'One or both players already have an active game'
      USING ERRCODE = '40001';
  END IF;

  -- Determine colors
  IF invitation.selected_color = 'white' THEN
    white_id := invitation.sender_id;
    black_id := invitation.receiver_id;
  ELSIF invitation.selected_color = 'black' THEN
    white_id := invitation.receiver_id;
    black_id := invitation.sender_id;
  ELSE
    -- Random color assignment
    IF random() < 0.5 THEN
      white_id := invitation.sender_id;
      black_id := invitation.receiver_id;
    ELSE
      white_id := invitation.receiver_id;
      black_id := invitation.sender_id;
    END IF;
  END IF;

  SELECT rating INTO white_rating_val FROM public.profiles WHERE id = white_id;
  SELECT rating INTO black_rating_val FROM public.profiles WHERE id = black_id;

  -- Create multiplayer game
  INSERT INTO public.games (
    white_player_id, black_player_id, white_rating, black_rating,
    time_control, status, result
  )
  VALUES (
    white_id, black_id, COALESCE(white_rating_val, 200), COALESCE(black_rating_val, 200),
    invitation.time_control, 'in_progress', 'in_progress'
  )
  RETURNING id INTO new_game_id;

  IF new_game_id IS NULL THEN
    RAISE EXCEPTION 'Unable to create multiplayer game room';
  END IF;

  DELETE FROM public.matchmaking_queue
  WHERE user_id IN (invitation.sender_id, invitation.receiver_id)
    AND status = 'queued';

  UPDATE public.game_invitations
  SET status = 'accepted',
      game_id = new_game_id,
      updated_at = NOW()
  WHERE id = p_invitation_id;

  RETURN jsonb_build_object(
    'status', 'accepted',
    'gameId', new_game_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.send_game_invitation(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.respond_game_invitation(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.send_game_invitation(TEXT, TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.respond_game_invitation(UUID, TEXT) TO authenticated;

NOTIFY pgrst, 'reload schema';
