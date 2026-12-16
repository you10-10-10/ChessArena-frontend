-- ChessArena player intelligence migration.
-- Safe to rerun. All rated updates use row locks and a single game completion state.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS rating INTEGER DEFAULT 200,
  ADD COLUMN IF NOT EXISTS country TEXT,
  ADD COLUMN IF NOT EXISTS biography TEXT,
  ADD COLUMN IF NOT EXISTS online_status TEXT NOT NULL DEFAULT 'offline';

ALTER TABLE public.games
  ADD COLUMN IF NOT EXISTS rated BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS format TEXT;

UPDATE public.games
SET format = CASE
  WHEN time_control IN ('1+0') THEN 'bullet'
  WHEN time_control IN ('3+0', '3+2', '5+0') THEN 'blitz'
  WHEN time_control IN ('10+0', '10+5') THEN 'rapid'
  ELSE 'classical'
END
WHERE format IS NULL;

CREATE TABLE IF NOT EXISTS public.player_ratings (
  profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  format TEXT NOT NULL CHECK (format IN ('bullet', 'blitz', 'rapid', 'classical')),
  rating INTEGER NOT NULL DEFAULT 200 CHECK (rating >= 0),
  highest_rating INTEGER NOT NULL DEFAULT 200,
  lowest_rating INTEGER NOT NULL DEFAULT 200,
  games_played INTEGER NOT NULL DEFAULT 0,
  wins INTEGER NOT NULL DEFAULT 0,
  losses INTEGER NOT NULL DEFAULT 0,
  draws INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (profile_id, format)
);

CREATE TABLE IF NOT EXISTS public.rating_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id UUID NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
  profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  format TEXT NOT NULL CHECK (format IN ('bullet', 'blitz', 'rapid', 'classical')),
  previous_rating INTEGER NOT NULL,
  new_rating INTEGER NOT NULL,
  rating_change INTEGER NOT NULL,
  result TEXT NOT NULL,
  played_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (game_id, profile_id)
);

CREATE TABLE IF NOT EXISTS public.achievements (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  icon TEXT
);

CREATE TABLE IF NOT EXISTS public.player_achievements (
  profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  achievement_id TEXT NOT NULL REFERENCES public.achievements(id) ON DELETE CASCADE,
  unlocked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  progress INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (profile_id, achievement_id)
);

CREATE TABLE IF NOT EXISTS public.opening_statistics (
  profile_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  opening_name TEXT NOT NULL,
  color TEXT NOT NULL CHECK (color IN ('white', 'black')),
  games_played INTEGER NOT NULL DEFAULT 0,
  wins INTEGER NOT NULL DEFAULT 0,
  losses INTEGER NOT NULL DEFAULT 0,
  draws INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (profile_id, opening_name, color)
);

INSERT INTO public.player_ratings (
  profile_id, format, rating, highest_rating, lowest_rating
)
SELECT
  p.id,
  formats.format,
  GREATEST(COALESCE(p.rating, 200), 0),
  GREATEST(COALESCE(p.rating, 200), 0),
  GREATEST(COALESCE(p.rating, 200), 0)
FROM public.profiles p
CROSS JOIN (VALUES ('bullet'), ('blitz'), ('rapid'), ('classical')) AS formats(format)
ON CONFLICT (profile_id, format) DO NOTHING;

INSERT INTO public.achievements (id, name, description, icon) VALUES
  ('first_victory', 'First Victory', 'Win your first rated game.', 'trophy'),
  ('rating_250', 'Rating 250', 'Reach 250 ChessArena Rating points.', 'medal'),
  ('rating_500', 'Rating 500', 'Reach 500 ChessArena Rating points.', 'medal'),
  ('rating_1000', 'Rating 1000', 'Reach 1000 ChessArena Rating points.', 'crown'),
  ('win_streak_5', 'Win Streak', 'Win 5 rated games in a row.', 'flame')
ON CONFLICT (id) DO NOTHING;

CREATE INDEX IF NOT EXISTS idx_rating_history_profile_played
  ON public.rating_history(profile_id, played_at DESC);
CREATE INDEX IF NOT EXISTS idx_rating_history_format
  ON public.rating_history(format, played_at DESC);
CREATE INDEX IF NOT EXISTS idx_player_ratings_format_rating
  ON public.player_ratings(format, rating DESC);

ALTER TABLE public.player_ratings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rating_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.achievements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_achievements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.opening_statistics ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public player ratings read" ON public.player_ratings;
CREATE POLICY "Public player ratings read" ON public.player_ratings
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Users read own rating history" ON public.rating_history;
CREATE POLICY "Users read own rating history" ON public.rating_history
  FOR SELECT USING (auth.uid() = profile_id);

DROP POLICY IF EXISTS "Public achievements read" ON public.achievements;
CREATE POLICY "Public achievements read" ON public.achievements
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Users read own achievements" ON public.player_achievements;
CREATE POLICY "Users read own achievements" ON public.player_achievements
  FOR SELECT USING (auth.uid() = profile_id);

DROP POLICY IF EXISTS "Users read own opening statistics" ON public.opening_statistics;
CREATE POLICY "Users read own opening statistics" ON public.opening_statistics
  FOR SELECT USING (auth.uid() = profile_id);

REVOKE ALL ON public.player_ratings, public.rating_history, public.achievements,
  public.player_achievements, public.opening_statistics
  FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.player_ratings, public.achievements TO anon, authenticated;
GRANT SELECT ON public.rating_history, public.player_achievements, public.opening_statistics
  TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.player_ratings, public.rating_history,
  public.achievements, public.player_achievements, public.opening_statistics
  TO service_role;

CREATE OR REPLACE FUNCTION public.apply_online_game_action(
  p_game_id UUID,
  p_actor_id UUID,
  p_expected_fen TEXT,
  p_action TEXT,
  p_next_fen TEXT DEFAULT NULL,
  p_moves JSONB DEFAULT NULL,
  p_pgn TEXT DEFAULT NULL,
  p_result TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  selected_game public.games%ROWTYPE;
  white_profile_rating INTEGER;
  black_profile_rating INTEGER;
  white_format_rating INTEGER;
  black_format_rating INTEGER;
  white_profile_change INTEGER;
  black_profile_change INTEGER;
  white_format_change INTEGER;
  black_format_change INTEGER;
  rating_format TEXT;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'Game actions must be submitted by the trusted server' USING ERRCODE = '42501';
  END IF;
  IF p_game_id IS NULL OR p_actor_id IS NULL OR p_expected_fen IS NULL THEN
    RAISE EXCEPTION 'Missing game action identity or state' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO selected_game
  FROM public.games
  WHERE id = p_game_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Game not found' USING ERRCODE = 'P0002';
  END IF;
  IF selected_game.white_player_id IS NULL OR selected_game.black_player_id IS NULL
    OR p_actor_id NOT IN (selected_game.white_player_id, selected_game.black_player_id) THEN
    RAISE EXCEPTION 'You are not a participant in this game' USING ERRCODE = '42501';
  END IF;
  IF selected_game.status <> 'in_progress' OR selected_game.result <> 'in_progress' THEN
    RAISE EXCEPTION 'Game is not in progress' USING ERRCODE = '40001';
  END IF;
  IF selected_game.fen IS DISTINCT FROM p_expected_fen THEN
    RAISE EXCEPTION 'Game changed; refresh before retrying' USING ERRCODE = '40001';
  END IF;

  IF p_action = 'move' THEN
    IF (split_part(selected_game.fen, ' ', 2) = 'w'
        AND p_actor_id <> selected_game.white_player_id)
      OR (split_part(selected_game.fen, ' ', 2) = 'b'
        AND p_actor_id <> selected_game.black_player_id) THEN
      RAISE EXCEPTION 'It is not your turn' USING ERRCODE = '42501';
    END IF;
    IF p_next_fen IS NULL OR BTRIM(p_next_fen) = ''
      OR p_moves IS NULL OR jsonb_typeof(p_moves) <> 'array'
      OR p_pgn IS NULL OR p_result IS NULL
      OR p_result NOT IN ('in_progress', 'white_wins', 'black_wins', 'draw')
      OR jsonb_typeof(COALESCE(selected_game.moves, '[]'::jsonb)) <> 'array' THEN
      RAISE EXCEPTION 'Invalid move state' USING ERRCODE = '22023';
    END IF;
    IF EXISTS (
      SELECT 1
      FROM jsonb_array_elements(p_moves) AS submitted_move(value)
      WHERE jsonb_typeof(submitted_move.value) <> 'string'
    ) OR jsonb_array_length(p_moves)
      <> jsonb_array_length(COALESCE(selected_game.moves, '[]'::jsonb)) + 1 THEN
      RAISE EXCEPTION 'Move history is invalid' USING ERRCODE = '22023';
    END IF;
    IF selected_game.moves IS NOT NULL AND EXISTS (
      SELECT 1
      FROM jsonb_array_elements(selected_game.moves) WITH ORDINALITY AS old_move(value, position)
      WHERE p_moves->(old_move.position - 1) IS DISTINCT FROM old_move.value
    ) THEN
      RAISE EXCEPTION 'Move history changed; refresh before retrying' USING ERRCODE = '40001';
    END IF;

    UPDATE public.games
    SET fen = p_next_fen,
        moves = p_moves,
        pgn = p_pgn,
        result = p_result,
        status = CASE WHEN p_result = 'in_progress' THEN 'in_progress' ELSE 'completed' END,
        ended_at = CASE WHEN p_result = 'in_progress' THEN NULL ELSE NOW() END,
        updated_at = NOW()
    WHERE id = p_game_id
    RETURNING * INTO selected_game;
  ELSIF p_action = 'resign' THEN
    p_result := CASE
      WHEN p_actor_id = selected_game.white_player_id THEN 'black_wins'
      ELSE 'white_wins'
    END;
    UPDATE public.games
    SET result = p_result,
        status = 'completed',
        ended_at = NOW(),
        updated_at = NOW()
    WHERE id = p_game_id
    RETURNING * INTO selected_game;
  ELSE
    RAISE EXCEPTION 'Invalid game action' USING ERRCODE = '22023';
  END IF;

  IF selected_game.status <> 'completed' THEN
    RETURN jsonb_build_object('status', selected_game.status, 'result', selected_game.result);
  END IF;

  IF COALESCE(selected_game.rated, TRUE) = FALSE
    OR selected_game.result IN ('abandoned', 'in_progress') THEN
    UPDATE public.games
    SET white_rating_change = 0, black_rating_change = 0
    WHERE id = p_game_id;
    RETURN jsonb_build_object(
      'status', selected_game.status,
      'result', selected_game.result,
      'whiteRatingChange', 0,
      'blackRatingChange', 0
    );
  END IF;

  rating_format := CASE
    WHEN selected_game.format IS NOT NULL THEN selected_game.format
    WHEN selected_game.time_control = '1+0' THEN 'bullet'
    WHEN selected_game.time_control IN ('3+0', '3+2', '5+0') THEN 'blitz'
    WHEN selected_game.time_control IN ('10+0', '10+5') THEN 'rapid'
    ELSE 'classical'
  END;
  IF rating_format NOT IN ('bullet', 'blitz', 'rapid', 'classical') THEN
    RAISE EXCEPTION 'Invalid game rating format' USING ERRCODE = '22023';
  END IF;

  PERFORM profile.id
  FROM public.profiles AS profile
  WHERE profile.id IN (selected_game.white_player_id, selected_game.black_player_id)
  ORDER BY profile.id
  FOR UPDATE;

  SELECT COALESCE(white.rating, 200), COALESCE(black.rating, 200)
  INTO white_profile_rating, black_profile_rating
  FROM public.profiles AS white
  JOIN public.profiles AS black ON black.id = selected_game.black_player_id
  WHERE white.id = selected_game.white_player_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'A game participant profile is missing' USING ERRCODE = '23503';
  END IF;

  INSERT INTO public.player_ratings (
    profile_id, format, rating, highest_rating, lowest_rating
  )
  SELECT
    profile.id,
    rating_format,
    GREATEST(COALESCE(profile.rating, 200), 0),
    GREATEST(COALESCE(profile.rating, 200), 0),
    GREATEST(COALESCE(profile.rating, 200), 0)
  FROM public.profiles AS profile
  WHERE profile.id IN (selected_game.white_player_id, selected_game.black_player_id)
  ON CONFLICT (profile_id, format) DO NOTHING;

  PERFORM player_rating.profile_id
  FROM public.player_ratings AS player_rating
  WHERE player_rating.format = rating_format
    AND player_rating.profile_id IN (selected_game.white_player_id, selected_game.black_player_id)
  ORDER BY player_rating.profile_id
  FOR UPDATE;

  SELECT white.rating, black.rating
  INTO white_format_rating, black_format_rating
  FROM public.player_ratings AS white
  JOIN public.player_ratings AS black
    ON black.profile_id = selected_game.black_player_id
   AND black.format = rating_format
  WHERE white.profile_id = selected_game.white_player_id
    AND white.format = rating_format;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'A participant format rating is missing' USING ERRCODE = '23503';
  END IF;

  white_profile_change := GREATEST(
    0,
    white_profile_rating + CASE selected_game.result
      WHEN 'white_wins' THEN 8
      WHEN 'black_wins' THEN -8
      ELSE 0
    END
  ) - white_profile_rating;
  black_profile_change := GREATEST(
    0,
    black_profile_rating + CASE selected_game.result
      WHEN 'white_wins' THEN -8
      WHEN 'black_wins' THEN 8
      ELSE 0
    END
  ) - black_profile_rating;
  white_format_change := GREATEST(
    0,
    white_format_rating + CASE selected_game.result
      WHEN 'white_wins' THEN 8
      WHEN 'black_wins' THEN -8
      ELSE 0
    END
  ) - white_format_rating;
  black_format_change := GREATEST(
    0,
    black_format_rating + CASE selected_game.result
      WHEN 'white_wins' THEN -8
      WHEN 'black_wins' THEN 8
      ELSE 0
    END
  ) - black_format_rating;

  UPDATE public.player_ratings
  SET rating = white_format_rating + white_format_change,
      highest_rating = GREATEST(highest_rating, white_format_rating + white_format_change),
      lowest_rating = LEAST(lowest_rating, white_format_rating + white_format_change),
      games_played = games_played + 1,
      wins = wins + CASE WHEN selected_game.result = 'white_wins' THEN 1 ELSE 0 END,
      losses = losses + CASE WHEN selected_game.result = 'black_wins' THEN 1 ELSE 0 END,
      draws = draws + CASE WHEN selected_game.result = 'draw' THEN 1 ELSE 0 END,
      updated_at = NOW()
  WHERE profile_id = selected_game.white_player_id AND format = rating_format;

  UPDATE public.player_ratings
  SET rating = black_format_rating + black_format_change,
      highest_rating = GREATEST(highest_rating, black_format_rating + black_format_change),
      lowest_rating = LEAST(lowest_rating, black_format_rating + black_format_change),
      games_played = games_played + 1,
      wins = wins + CASE WHEN selected_game.result = 'black_wins' THEN 1 ELSE 0 END,
      losses = losses + CASE WHEN selected_game.result = 'white_wins' THEN 1 ELSE 0 END,
      draws = draws + CASE WHEN selected_game.result = 'draw' THEN 1 ELSE 0 END,
      updated_at = NOW()
  WHERE profile_id = selected_game.black_player_id AND format = rating_format;

  INSERT INTO public.rating_history (
    game_id, profile_id, format, previous_rating, new_rating, rating_change, result
  ) VALUES
    (p_game_id, selected_game.white_player_id, rating_format, white_format_rating,
     white_format_rating + white_format_change, white_format_change, selected_game.result),
    (p_game_id, selected_game.black_player_id, rating_format, black_format_rating,
     black_format_rating + black_format_change, black_format_change, selected_game.result);

  UPDATE public.profiles
  SET rating = GREATEST(0, COALESCE(rating, 200) + white_profile_change),
      games_played = COALESCE(games_played, 0) + 1,
      wins = COALESCE(wins, 0) + CASE WHEN selected_game.result = 'white_wins' THEN 1 ELSE 0 END,
      losses = COALESCE(losses, 0) + CASE WHEN selected_game.result = 'black_wins' THEN 1 ELSE 0 END,
      draws = COALESCE(draws, 0) + CASE WHEN selected_game.result = 'draw' THEN 1 ELSE 0 END,
      updated_at = NOW()
  WHERE id = selected_game.white_player_id;

  UPDATE public.profiles
  SET rating = GREATEST(0, COALESCE(rating, 200) + black_profile_change),
      games_played = COALESCE(games_played, 0) + 1,
      wins = COALESCE(wins, 0) + CASE WHEN selected_game.result = 'black_wins' THEN 1 ELSE 0 END,
      losses = COALESCE(losses, 0) + CASE WHEN selected_game.result = 'white_wins' THEN 1 ELSE 0 END,
      draws = COALESCE(draws, 0) + CASE WHEN selected_game.result = 'draw' THEN 1 ELSE 0 END,
      updated_at = NOW()
  WHERE id = selected_game.black_player_id;

  UPDATE public.games
  SET white_rating_change = white_profile_change,
      black_rating_change = black_profile_change
  WHERE id = p_game_id;

  RETURN jsonb_build_object(
    'status', selected_game.status,
    'result', selected_game.result,
    'format', rating_format,
    'whiteRatingChange', white_profile_change,
    'blackRatingChange', black_profile_change,
    'whiteFormatRatingChange', white_format_change,
    'blackFormatRatingChange', black_format_change
  );
END;
$$;

REVOKE ALL ON FUNCTION public.apply_online_game_action(UUID, UUID, TEXT, TEXT, TEXT, JSONB, TEXT, TEXT)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.apply_online_game_action(UUID, UUID, TEXT, TEXT, TEXT, JSONB, TEXT, TEXT)
  TO service_role;
