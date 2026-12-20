-- Authenticated game reads stay limited to participants through the existing RLS policy.
DO $guard$
DECLARE
  games_rls_enabled BOOLEAN;
  select_policy_count INTEGER;
  participant_policy TEXT;
BEGIN
  IF to_regclass('public.games') IS NULL THEN
    RAISE EXCEPTION 'public.games is missing; refusing to grant game read access';
  END IF;

  SELECT relrowsecurity
  INTO games_rls_enabled
  FROM pg_catalog.pg_class
  WHERE oid = 'public.games'::regclass;

  IF games_rls_enabled IS DISTINCT FROM TRUE THEN
    RAISE EXCEPTION 'RLS is not enabled on public.games; refusing to grant game read access';
  END IF;

  SELECT count(*),
    max(regexp_replace(lower(qual), '[[:space:]()]', '', 'g'))
  INTO select_policy_count, participant_policy
  FROM pg_catalog.pg_policies
  WHERE schemaname = 'public'
    AND tablename = 'games'
    AND cmd IN ('SELECT', 'ALL')
    AND roles && ARRAY['public'::name, 'authenticated'::name];

  IF select_policy_count <> 1
    OR participant_policy IS DISTINCT FROM 'auth.uid=white_player_idorauth.uid=black_player_id' THEN
    RAISE EXCEPTION 'public.games does not have exactly the expected participant-only read policy';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_catalog.pg_attribute AS column_info
    WHERE column_info.attrelid = 'public.games'::regclass
      AND column_info.attnum > 0
      AND NOT column_info.attisdropped
      AND pg_catalog.has_column_privilege(
        'anon',
        'public.games',
        column_info.attname,
        'SELECT'
      )
  ) THEN
    RAISE EXCEPTION 'anon or PUBLIC already has SELECT access to public.games; refusing to proceed';
  END IF;

  IF pg_catalog.has_table_privilege('authenticated', 'public.games', 'SELECT') THEN
    RAISE EXCEPTION 'authenticated already has table-wide SELECT on public.games; refusing to proceed';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_catalog.pg_attribute AS column_info
    WHERE column_info.attrelid = 'public.games'::regclass
      AND column_info.attnum > 0
      AND NOT column_info.attisdropped
      AND pg_catalog.has_column_privilege(
        'authenticated',
        'public.games',
        column_info.attname,
        'SELECT'
      )
      AND column_info.attname NOT IN (
        'id',
        'white_player_id',
        'black_player_id',
        'white_rating',
        'black_rating',
        'white_rating_change',
        'black_rating_change',
        'time_control',
        'status',
        'result',
        'moves',
        'fen',
        'started_at',
        'ended_at',
        'updated_at',
        'pgn'
      )
  ) THEN
    RAISE EXCEPTION 'authenticated has unexpected column-level SELECT on public.games; refusing to proceed';
  END IF;
END
$guard$;

GRANT SELECT (
  id,
  white_player_id,
  black_player_id,
  white_rating,
  black_rating,
  white_rating_change,
  black_rating_change,
  time_control,
  status,
  result,
  moves,
  fen,
  started_at,
  ended_at,
  updated_at,
  pgn
)
ON TABLE public.games
TO authenticated;
