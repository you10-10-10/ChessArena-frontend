# ChessArena staging deployment plan

## Target and safety gates

- Target project reference: `hyrywxocvjnbdzwojfds`
- Production project reference: `scvlesqzxkpijukxzfof` — never connect to or modify it.
- Pinned session pooler: `aws-1-eu-north-1.pooler.supabase.com`
- Project-scoped database user: `postgres.hyrywxocvjnbdzwojfds`
- Database and port: `postgres` on TCP 5432
- `DATABASE_URL` must be the pinned Staging pooler URL with `sslmode=verify-full`.
- Do not use `POSTGRES_URL`, `SUPABASE_DB_URL`, direct hosts, or Production credentials.

The static preflight and apply requirements are documented in
[`scripts/migrate/README.md`](../../scripts/migrate/README.md). Local static
validation does not connect to a database. Applying also requires
`ALLOW_STAGING_MIGRATE=1`, verified TLS, the database identity marker, and the
runner's PostgreSQL/schema checks. The Staging target and its current state
still require independent verification before authorizing an apply.

## Pre-deployment requirements

1. Confirm the staging dashboard is healthy and that no one has applied unexpected migration changes.
2. Create a recoverable staging backup or snapshot with an approved Supabase method. The existing Free-plan dashboard has no scheduled backups; do not treat the local Docker restore dump or container volume as a Supabase rollback mechanism.
   - The existing local archive is a small staging metadata dump with no application `public` tables or puzzle entries in its TOC. It is not suitable as the pre-deployment rollback artifact.
3. Record and test the restore procedure in a separate staging restore target. Do not reuse or modify existing local Docker containers or volumes.
4. Use a dedicated staging database password and TLS CA certificate supplied through an approved secret store.
5. Reconfirm extensions and baseline objects from catalog metadata. Required application dependencies include `pgcrypto`, `uuid-ossp`, and any extension already required by the SQL files.
6. Verify the target with read-only catalog queries only: project identity, PostgreSQL version, schemas, tables, indexes, constraints, extensions, migration history, and effective roles/grants.
7. Obtain explicit authorization for the selected migration scope. The standalone puzzle-view migration is disabled; use only the guarded unified runner.

## Migration scope

For a staging database that needs the complete application schema, the runner applies these nine files in one transaction:

1. `sql/schema.sql`
2. `sql/fix_matchmaking_and_seed_puzzles.sql`
3. `sql/player_intelligence.sql`
4. `sql/verified_puzzles_seed.sql`
5. `sql/puzzle_security_and_progress.sql`
6. `sql/puzzle_public_catalog_view.sql`
7. `sql/game_invitations.sql`
8. `sql/shareable_game_challenges.sql`
9. `sql/game_read_access.sql`

The runner runs `BEGIN`, concatenates and executes the complete ordered SQL, then `COMMIT`. If execution fails, it attempts `ROLLBACK`. If rollback itself fails, stop and inspect the database before retrying.

Do not add, reorder, split, or substitute files in the authorized sequence.

## Read-only preflight commands

Run these local static checks before any database operation:

```powershell
npm test -- --runInBand
npx tsc --noEmit --pretty false
npx eslint scripts/migrate.js scripts/migrate-staging.js scripts/puzzle-pipeline.mjs src/app/api/games/[gameId]/route.ts __tests__/gameApi.test.ts __tests__/migrationSafety.test.ts
npm run puzzles:validate
npm run build
git diff --check
node --check scripts/migrate-staging.js
node --check scripts/migrate.js
node --check scripts/puzzle-pipeline.mjs
```

## Staging deployment commands

Populate the required Staging process environment as documented in the migration
README. Do not put the password or TLS private material in shell history, source
control, `.env.local`, or reports. First run the static preflight (no database
connection), then explicitly opt in to apply:

```powershell
npm run db:preflight:staging
npm run db:check:staging
$env:ALLOW_STAGING_MIGRATE = "1"
try {
  npm run db:migrate:staging
}
finally {
  $env:ALLOW_STAGING_MIGRATE = "0"
}
```

The runner itself must be the only database migration entry point. Do not run individual SQL files manually unless a separate narrower authorization replaces this plan.

## Post-deployment verification

Perform read-only checks only:

1. Verify project identity and that the pooler host resolves to staging.
2. Verify PostgreSQL version and required extensions.
3. Verify every migration file has reached the target and no migration left partial objects.
4. Verify schemas, tables, indexes, constraints, triggers, functions, relationships, RLS, and role grants.
5. Verify `public.apply_online_game_action` exists once and executes only for `service_role`.
6. Verify exactly 100 rows satisfy:
   - `managed_catalog_id = 'verified_lichess_100_v1'`
   - `source = 'lichess-puzzle-database'`
   - `is_active = true`
   - `is_verified = true`
7. Verify the 100 rows are unique by `(source, source_id)`, and preserve all unmarked legacy/unrelated puzzle rows.
8. Verify public puzzle column grants exclude `solution_moves` and `explanation`.
9. Verify initial puzzle ratings are 100 and only solved/failed terminal transitions apply +8/-8.
10. Exercise staging with dedicated test accounts and mock no private or real user data.

## Rollback

The preferred rollback is the approved pre-deployment staging snapshot/backup restored by the staging platform workflow. Do not restore the existing local Docker dump into the Supabase staging project, and do not modify or delete the existing local Docker container or volume.

If a migration transaction rolls back successfully, rerun only after identifying and correcting the target-state or SQL issue and obtaining fresh authorization.

If commit succeeded and a verification gate fails, stop writes and use the verified staging snapshot/restore workflow. Do not improvise inverse SQL, drop tables, truncate data, or delete puzzle rows.
