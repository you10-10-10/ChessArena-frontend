-- Enables Realtime notifications from the existing friendship and message records.
-- Notification history remains sourced from friendships, game_invitations,
-- direct_messages, and games; this migration does not add a duplicate store.

CREATE OR REPLACE FUNCTION public.decline_friend_request(p_friendship_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  requesting_user UUID := auth.uid();
BEGIN
  IF requesting_user IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.friendships
  WHERE id = p_friendship_id
    AND friend_id = requesting_user
    AND status = 'pending';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Friend request is no longer pending' USING ERRCODE = 'P0002';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.decline_friend_request(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.decline_friend_request(UUID) TO authenticated;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'friendships'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.friendships;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'direct_messages'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.direct_messages;
    END IF;
  END IF;
END;
$$;
