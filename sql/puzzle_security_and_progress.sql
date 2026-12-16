-- Puzzle security and per-user puzzle rating/history.
-- Apply only after verified_puzzles_seed.sql; this migration is not applied automatically
-- to a remote database by this source change.

REVOKE SELECT ON public.puzzles FROM PUBLIC, anon, authenticated;
REVOKE SELECT (solution_moves, explanation, engine_verification)
  ON public.puzzles FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS public.puzzle_ratings (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL DEFAULT 100 CHECK (rating >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.puzzle_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  puzzle_id UUID NOT NULL REFERENCES public.puzzles(id) ON DELETE CASCADE,
  client_request_id UUID NOT NULL,
  status TEXT NOT NULL DEFAULT 'in_progress'
    CHECK (status IN ('in_progress', 'solved', 'failed')),
  current_move_index INTEGER NOT NULL DEFAULT 0 CHECK (current_move_index >= 0),
  current_fen TEXT NOT NULL,
  submitted_moves JSONB NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(submitted_moves) = 'array'),
  hints_used SMALLINT NOT NULL DEFAULT 0 CHECK (hints_used BETWEEN 0 AND 3),
  rating_before INTEGER,
  rating_after INTEGER,
  rating_change INTEGER NOT NULL DEFAULT 0,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  UNIQUE (user_id, puzzle_id, client_request_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS puzzle_attempts_one_active_per_puzzle
  ON public.puzzle_attempts (user_id, puzzle_id)
  WHERE status = 'in_progress';
CREATE INDEX IF NOT EXISTS puzzle_attempts_user_history
  ON public.puzzle_attempts (user_id, started_at DESC);

ALTER TABLE public.puzzle_ratings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.puzzle_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.puzzle_ratings, public.puzzle_attempts FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.puzzle_ratings, public.puzzle_attempts TO service_role;

CREATE OR REPLACE FUNCTION public.start_puzzle_attempt(
  p_user_id UUID,
  p_puzzle_id UUID,
  p_client_request_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  selected_attempt public.puzzle_attempts%ROWTYPE;
  selected_rating INTEGER;
BEGIN
  IF p_user_id IS NULL OR p_puzzle_id IS NULL OR p_client_request_id IS NULL THEN
    RAISE EXCEPTION 'puzzle_attempt_invalid_request' USING ERRCODE = '22023';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.puzzles
    WHERE id = p_puzzle_id
      AND is_active = TRUE
      AND is_verified = TRUE
  ) THEN
    RAISE EXCEPTION 'puzzle_not_available' USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO public.puzzle_ratings (user_id, rating)
  VALUES (p_user_id, 100)
  ON CONFLICT (user_id) DO NOTHING;

  SELECT rating INTO selected_rating
  FROM public.puzzle_ratings
  WHERE user_id = p_user_id
  FOR UPDATE;

  SELECT * INTO selected_attempt
  FROM public.puzzle_attempts
  WHERE user_id = p_user_id
    AND puzzle_id = p_puzzle_id
    AND client_request_id = p_client_request_id
  FOR UPDATE;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'attemptId', selected_attempt.id,
      'status', selected_attempt.status,
      'fen', selected_attempt.current_fen,
      'moveIndex', selected_attempt.current_move_index,
      'rating', selected_rating,
      'hintsUsed', selected_attempt.hints_used
    );
  END IF;

  SELECT * INTO selected_attempt
  FROM public.puzzle_attempts
  WHERE user_id = p_user_id
    AND puzzle_id = p_puzzle_id
    AND status = 'in_progress'
  FOR UPDATE;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'attemptId', selected_attempt.id,
      'status', selected_attempt.status,
      'fen', selected_attempt.current_fen,
      'moveIndex', selected_attempt.current_move_index,
      'rating', selected_rating,
      'hintsUsed', selected_attempt.hints_used
    );
  END IF;

  IF (
    SELECT COUNT(*)
    FROM public.puzzle_attempts
    WHERE user_id = p_user_id
      AND puzzle_id = p_puzzle_id
      AND started_at >= NOW() - INTERVAL '1 hour'
  ) >= 20 THEN
    RAISE EXCEPTION 'puzzle_attempt_rate_limited' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.puzzle_attempts (user_id, puzzle_id, client_request_id, current_fen)
  SELECT p_user_id, p_puzzle_id, p_client_request_id, puzzles.fen
  FROM public.puzzles AS puzzles
  WHERE puzzles.id = p_puzzle_id
    AND puzzles.is_active = TRUE
    AND puzzles.is_verified = TRUE
  ON CONFLICT DO NOTHING;

  SELECT * INTO selected_attempt
  FROM public.puzzle_attempts
  WHERE user_id = p_user_id
    AND puzzle_id = p_puzzle_id
    AND (
      client_request_id = p_client_request_id
      OR status = 'in_progress'
    )
  ORDER BY (client_request_id = p_client_request_id) DESC, started_at DESC
  LIMIT 1
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'puzzle_attempt_start_failed' USING ERRCODE = 'P0001';
  END IF;

  RETURN jsonb_build_object(
    'attemptId', selected_attempt.id,
    'status', selected_attempt.status,
    'fen', selected_attempt.current_fen,
    'moveIndex', selected_attempt.current_move_index,
    'rating', selected_rating,
    'hintsUsed', selected_attempt.hints_used
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.consume_puzzle_hint(
  p_user_id UUID,
  p_attempt_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  selected_attempt public.puzzle_attempts%ROWTYPE;
BEGIN
  SELECT * INTO selected_attempt
  FROM public.puzzle_attempts
  WHERE id = p_attempt_id
    AND user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'puzzle_attempt_not_found' USING ERRCODE = 'P0002';
  END IF;
  IF selected_attempt.status <> 'in_progress' THEN
    RAISE EXCEPTION 'puzzle_attempt_not_active' USING ERRCODE = 'P0001';
  END IF;
  IF selected_attempt.hints_used >= 3 THEN
    RAISE EXCEPTION 'puzzle_hint_limit_reached' USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.puzzle_attempts
  SET hints_used = hints_used + 1,
      updated_at = NOW()
  WHERE id = selected_attempt.id
  RETURNING * INTO selected_attempt;

  RETURN jsonb_build_object('hintsUsed', selected_attempt.hints_used);
END;
$$;

CREATE OR REPLACE FUNCTION public.apply_puzzle_attempt_move(
  p_user_id UUID,
  p_attempt_id UUID,
  p_expected_move_index INTEGER,
  p_submitted_move TEXT,
  p_is_correct BOOLEAN,
  p_next_fen TEXT,
  p_next_move_index INTEGER,
  p_is_solved BOOLEAN
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  selected_attempt public.puzzle_attempts%ROWTYPE;
  current_rating INTEGER;
  updated_rating INTEGER;
  applied_change INTEGER := 0;
  next_status TEXT;
  next_fen TEXT;
  next_move_index INTEGER;
BEGIN
  IF p_submitted_move IS NULL OR length(p_submitted_move) > 32 THEN
    RAISE EXCEPTION 'puzzle_move_invalid' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.puzzle_ratings (user_id, rating)
  VALUES (p_user_id, 100)
  ON CONFLICT (user_id) DO NOTHING;

  SELECT rating INTO current_rating
  FROM public.puzzle_ratings
  WHERE user_id = p_user_id
  FOR UPDATE;

  SELECT * INTO selected_attempt
  FROM public.puzzle_attempts
  WHERE id = p_attempt_id
    AND user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'puzzle_attempt_not_found' USING ERRCODE = 'P0002';
  END IF;

  IF selected_attempt.status <> 'in_progress'
     OR selected_attempt.current_move_index <> p_expected_move_index THEN
    RETURN jsonb_build_object(
      'accepted', FALSE,
      'status', selected_attempt.status,
      'fen', selected_attempt.current_fen,
      'moveIndex', selected_attempt.current_move_index,
      'rating', COALESCE(selected_attempt.rating_after, current_rating, 100),
      'ratingChange', selected_attempt.rating_change
    );
  END IF;

  IF p_is_correct AND (
    p_next_fen IS NULL
    OR p_next_move_index <= p_expected_move_index
    OR p_next_move_index > 200
  ) THEN
    RAISE EXCEPTION 'puzzle_next_state_invalid' USING ERRCODE = '22023';
  END IF;
  IF p_is_solved AND NOT p_is_correct THEN
    RAISE EXCEPTION 'puzzle_result_invalid' USING ERRCODE = '22023';
  END IF;

  next_status := CASE
    WHEN NOT p_is_correct THEN 'failed'
    WHEN p_is_solved THEN 'solved'
    ELSE 'in_progress'
  END;
  next_fen := CASE WHEN p_is_correct THEN p_next_fen ELSE selected_attempt.current_fen END;
  next_move_index := CASE
    WHEN p_is_correct THEN p_next_move_index
    ELSE selected_attempt.current_move_index
  END;

  IF next_status IN ('solved', 'failed') THEN
    updated_rating := CASE
      WHEN next_status = 'solved' THEN current_rating + 8
      ELSE GREATEST(0, current_rating - 8)
    END;
    applied_change := updated_rating - current_rating;

    UPDATE public.puzzle_ratings
    SET rating = updated_rating,
        updated_at = NOW()
    WHERE user_id = p_user_id;

    UPDATE public.puzzle_attempts
    SET status = next_status,
        current_fen = next_fen,
        current_move_index = next_move_index,
        submitted_moves = submitted_moves || jsonb_build_array(p_submitted_move),
        rating_before = current_rating,
        rating_after = updated_rating,
        rating_change = applied_change,
        updated_at = NOW(),
        completed_at = NOW()
    WHERE id = selected_attempt.id
    RETURNING * INTO selected_attempt;
  ELSE
    UPDATE public.puzzle_attempts
    SET current_fen = next_fen,
        current_move_index = next_move_index,
        submitted_moves = submitted_moves || jsonb_build_array(p_submitted_move),
        updated_at = NOW()
    WHERE id = selected_attempt.id
    RETURNING * INTO selected_attempt;
    updated_rating := COALESCE(current_rating, 100);
  END IF;

  RETURN jsonb_build_object(
    'accepted', TRUE,
    'status', selected_attempt.status,
    'fen', selected_attempt.current_fen,
    'moveIndex', selected_attempt.current_move_index,
    'rating', updated_rating,
    'ratingChange', applied_change
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_puzzle_history(p_user_id UUID)
RETURNS JSONB
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', history.id,
        'puzzleId', history.puzzle_id,
        'status', history.status,
        'ratingChange', history.rating_change,
        'ratingAfter', history.rating_after,
        'startedAt', history.started_at,
        'completedAt', history.completed_at
      )
      ORDER BY history.started_at DESC
    ),
    '[]'::jsonb
  )
  FROM (
    SELECT id, puzzle_id, status, rating_change, rating_after, started_at, completed_at
    FROM public.puzzle_attempts
    WHERE user_id = p_user_id
    ORDER BY started_at DESC
    LIMIT 20
  ) AS history;
$$;

REVOKE ALL ON FUNCTION public.start_puzzle_attempt(UUID, UUID, UUID)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.consume_puzzle_hint(UUID, UUID)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.apply_puzzle_attempt_move(UUID, UUID, INTEGER, TEXT, BOOLEAN, TEXT, INTEGER, BOOLEAN)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_puzzle_history(UUID)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.start_puzzle_attempt(UUID, UUID, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.consume_puzzle_hint(UUID, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.apply_puzzle_attempt_move(UUID, UUID, INTEGER, TEXT, BOOLEAN, TEXT, INTEGER, BOOLEAN)
  TO service_role;
GRANT EXECUTE ON FUNCTION public.get_puzzle_history(UUID) TO service_role;
