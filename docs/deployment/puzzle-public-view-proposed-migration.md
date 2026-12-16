# Proposed public puzzle catalog security migration

## Purpose

This local migration is proposed only; it has not been executed. It adds
`public.public_puzzle_catalog` with the nine fields used by the browser. The
migration does not insert, update, or delete puzzle rows, so puzzle UUIDs and
catalog records remain unchanged.

## SQL

See `sql/puzzle_public_catalog_view.sql`.

## Security configuration

- The view uses `security_invoker = true`; base-table privileges and RLS are
  checked as the caller, not as the view owner. Its owner is whoever executes
  `CREATE VIEW`; local files do not establish the live database owner. The
  view owner does not supply the privileges used for public callers.
- `security_barrier = true` prevents unsafe, non-leakproof caller predicates
  from being pushed ahead of the view's active/verified filter.
- The source schema has RLS enabled and a permissive `"Puzzles public"` policy.
  The migration adds a restrictive active-and-verified policy. This is
  important because invoker views need narrowly-scoped base-column privileges;
  without the restrictive policy, a direct query of those columns could see
  inactive or unverified rows.
- The only base-table column grants are the nine catalog fields and the two
  predicate fields needed by the view. Table-level `SELECT` is revoked, and
  known non-catalog and sensitive column grants are revoked. Public roles
  cannot select `solution_moves`, `explanation`, or `engine_verification`.
- The view exposes only `id`, `fen`, `rating`, `category`, `difficulty`,
  `themes`, `source_url`, `attribution`, and `source_license`; its `SELECT`
  grant covers only that safe projection.
- Server-side puzzle verification continues to use the service-role admin
  client and the existing RPC/table flow; it does not query the public view.

PostgreSQL 15 or newer is required for `security_invoker` view options. Confirm
the target server version during a separately authorized deployment. The
restrictive policy depends on RLS being enabled; the migration enables it and
fails closed if no permissive SELECT policy exists.

## Application change

`src/app/puzzles/page.tsx` queries `public_puzzle_catalog` and explicitly
selects only the nine approved fields. It does not request the active/verified
flags because the view and restrictive RLS policy enforce those conditions.

No attempt, hint, history, explanation, or move-verification route needs to
use the view. Those flows must continue to use `puzzle_attempts`,
`puzzle_ratings`, and service-role RPCs.

## Rollback SQL

The rollback removes only the view, its restrictive policy, and grants added
for this view. It restores the safe column grants from `sql/schema.sql`.

```sql
BEGIN;

REVOKE ALL ON TABLE public.public_puzzle_catalog FROM PUBLIC, anon, authenticated;
DROP VIEW IF EXISTS public.public_puzzle_catalog;
DROP POLICY IF EXISTS "Public puzzle catalog only active verified"
  ON public.puzzles;

REVOKE SELECT (
  themes,
  source_url,
  attribution,
  source_license,
  is_active,
  is_verified
) ON TABLE public.puzzles FROM PUBLIC, anon, authenticated;
GRANT SELECT (id, fen, rating, category, difficulty, created_at)
  ON TABLE public.puzzles TO anon, authenticated;

COMMIT;
```

Rollback leaves `public.puzzles`, its UUIDs, and all puzzle records unchanged.
It also leaves RLS enabled and retains the original `"Puzzles public"` policy.

## Local verification and post-approval database checks

Local tests can validate the SQL source, projection, grants, RLS mode, migration
ordering, and API authorization contracts. They cannot prove the live database
role grants or RLS behavior without connecting to a database; no such
connection is made in this phase.

After separate approval to apply this migration, verify using `anon` and
`authenticated` sessions:

1. Selecting all nine view fields succeeds and every returned row is active
   and verified.
2. `has_table_privilege(role, 'public.puzzles', 'SELECT')` is false.
3. `has_column_privilege` is false for `solution_moves`, `explanation`,
   `engine_verification`, and other unapproved columns.
4. `SELECT * FROM public.puzzles` and each sensitive-column query fail with
   insufficient privilege.
5. Selecting safe columns directly from `public.puzzles` returns only active,
   verified rows due to the restrictive RLS policy.
6. Attempt, hint, history, and explanation endpoints preserve their existing
   authenticated-user and solved-attempt authorization.

The migration has been added after the verified seed and puzzle-security
migrations in `scripts/migrate-staging.js`, but no migration runner or SQL has
been executed. Applying it still requires separate authorization.
