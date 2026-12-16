-- Proposed Staging-only migration. Not executed.
-- Public catalog access is limited to verified, active puzzle metadata.
-- Transaction boundaries are owned by scripts/migrate-staging.js.

ALTER TABLE public.puzzles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public puzzle catalog only active verified" ON public.puzzles;
CREATE POLICY "Public puzzle catalog only active verified"
  ON public.puzzles
  AS RESTRICTIVE
  FOR SELECT
  USING (is_active IS TRUE AND is_verified IS TRUE);

REVOKE SELECT ON TABLE public.puzzles FROM PUBLIC, anon, authenticated;
REVOKE SELECT (
  created_at,
  managed_catalog_id,
  solution_moves,
  source,
  source_id,
  source_game_url,
  explanation,
  source_popularity,
  source_plays,
  source_rating_deviation,
  verified_at,
  engine_verification
) ON TABLE public.puzzles FROM PUBLIC, anon, authenticated;
GRANT SELECT (
  id,
  fen,
  rating,
  category,
  difficulty,
  themes,
  source_url,
  attribution,
  source_license,
  is_active,
  is_verified
) ON TABLE public.puzzles TO anon, authenticated;

DROP VIEW IF EXISTS public.public_puzzle_catalog;
CREATE VIEW public.public_puzzle_catalog
WITH (security_barrier = true, security_invoker = true)
AS
SELECT
  id,
  fen,
  rating,
  category,
  difficulty,
  themes,
  source_url,
  attribution,
  source_license
FROM public.puzzles
WHERE is_active = TRUE
  AND is_verified = TRUE;

REVOKE ALL ON TABLE public.public_puzzle_catalog FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.public_puzzle_catalog TO anon, authenticated;
