# Chess Arena Architecture Audit — Revalidation Report

**Review date:** 2026-12-12
**Review scope:** Documentation and source review, followed by local puzzle-flow hardening. The two puzzle migrations are not applied. No database, production data, auth settings, environment variables, or deployment were changed.

## Executive assessment

The prior architecture audit was useful as a map but overstated puzzle readiness, missed both an unauthenticated hint oracle and a public-client explanation query, and did not identify a cross-entry-point active-game race or the conflicting license declaration for `lichess-org/stockfish-web`. The corrected audit is in [`ARCHITECTURE_AUDIT.md`](../../ARCHITECTURE_AUDIT.md).

The source audit found seven invalid legacy puzzle seeds. The already-verified 100-record Lichess CC0 catalog was preserved. Local code now requires authentication for puzzle attempts, validates moves from server-held attempt state, emits progressive non-move hints, stores private history, and applies a rating change exactly once inside a locked SQL transition. The previous direct completion endpoint is retired. A new security/progress migration revokes public access to solution/explanation columns and creates per-user puzzle ratings and attempts, but neither it nor the catalog migration is applied or staging-tested. Eight focused API tests pass with mocked Supabase; they do not prove database behavior. The catalog and source solution lines remain discoverable from the checked-in CC0 data and public source, so puzzle rating is not cheat-resistant competition. No live Supabase inspection was performed.

**Staging gate status:** no staging project identity or backup was supplied or discoverable locally. There is no Supabase config, linked project reference, or CLI in the workspace; `.env.local` was not read and process environment checks found no database/Supabase URL or service-role variable. After the owner signed in, the dashboard showed one visible organization with one project (generic name, reference `scvlesqzxkpijukxzfof`, `eu-north-1`, Nano); it was not confirmed as staging or production, and no separate staging project was visible in that organization. A separate `chessarena-staging` creation form was prepared with EU North and RLS-on defaults. The dashboard continued to report “Password is required,” so the project was not created. No individual project detail/database page, connection, permission query, or SQL was used. Verification remains blocked pending successful separate project creation/identity, recovery evidence, test accounts, and explicit migration authorization.

## 1. Documents reviewed

| Document | Review result |
|---|---|
| [`ARCHITECTURE_AUDIT.md`](../../ARCHITECTURE_AUDIT.md) | Reconciled against current checked-in source and SQL; corrected findings and added the revalidation addendum. |
| [`PRODUCTION_READINESS.md`](../../PRODUCTION_READINESS.md) | Historical claims distinguished from current local test/build evidence; puzzle, RLS, rating, and database-state notes updated. |
| [`README.md`](../../README.md) | Documents the legacy seed issue, 100-puzzle catalog, security migration, and public-source limitation. |
| [`puzzle-validation-report.md`](./puzzle-validation-report.md) | Existing catalog evidence plus the 100-note explanation-quality review and staging-only verification procedure. |
| `docs/architecture/` | Did not exist at review start. Created this requested report there; no duplicate audit documents were added. |
| `graphify-out/` | Preserved and not modified. It is generated navigation data, not treated as source-of-truth evidence where it could be stale. |

Relevant source evidence reviewed includes `package.json`, `scripts/migrate.js`, `scripts/puzzle-pipeline.mjs`, `sql/schema.sql`, `sql/verified_puzzles_seed.sql`, `sql/puzzle_security_and_progress.sql`, the puzzle API routes under `src/app/api/puzzles/`, `src/app/puzzles/page.tsx`, `__tests__/puzzleCatalogApi.test.ts`, and the previously reviewed game, invitation, auth, rating, and deployment-adjacent source listed in the sections below.

## 2. Technical claims verified

### Verified source facts

- The application is a Next.js App Router / React / TypeScript frontend using Supabase Auth, PostgreSQL, RLS policies, SQL RPCs, and authenticated API routes. The active web game path is authenticated HTTP, SQL persistence, Supabase Realtime notifications, and polling fallback—not the standalone Socket.IO server.
- The game API checks authenticated participant identity and turn, validates moves with `chess.js`, then calls the SQL action RPC. The RPC locks the game row and checks its expected FEN. The game page reloads the durable row on Realtime updates and polls every three seconds.
- Direct invitations persist a validated setup and create the game on acceptance. The API returns a game ID and the UI navigates to `/game/[gameId]`; that page checks participant identity and reloads stored game state. This is source wiring, not proof the database-backed cross-account journey works.
- Core tables in `schema.sql` have RLS enabled and selected grants/policies. The profile read grant explicitly omits `profiles.preferences`; the separate `user_preferences` table is owner-scoped. The evidence does **not** support claiming that profile preferences are publicly readable.
- `scripts/migrate.js` concatenates seven SQL files in fixed order and executes them in one transaction. It has no migration ledger. `sql/fix_game_invitations.sql` is not part of that runner.
- The new `scripts/puzzle-pipeline.mjs` streams the official compressed Lichess data, removes its length-prefixed chunk markers, validates candidate positions/lines, checks selected first moves with Stockfish, and only emits the catalog after the 100-record gates pass. The checked-in report shows 6,217,718 source rows, 100 records (25 per band), 0 invalid, 0 duplicates, 0 missing attributions, and 100 engine-confirmed first moves.
- The public puzzle page selects only catalog fields and no longer selects `explanation`. Authenticated attempt creation, move validation, hints, history, and post-solve explanation use server routes and service-role operations. The move route checks the authenticated user's attempt, current move index, and server-stored FEN before validating against the private line; it returns board state but not SAN move/reply fields. The database migration that removes public `solution_moves`/`explanation` access remains unapplied and requires staging verification.
- Both the catalog seed and the follow-up security migration explicitly revoke column-level `SELECT` on `solution_moves` and `explanation` as well as table-level `SELECT`; the seed's public grant omits `explanation`. This prevents a canonical seed rerun from regranting those columns. Effective inherited grants still must be checked on staging.
- The new SQL transition locks the user's puzzle-rating row and attempt row in a consistent order, checks status and move-index compare-and-swap, and only applies +8 on a solved terminal transition or `max(0, rating - 8)` on a failed terminal transition. Terminal retries return persisted rating data without reapplying a delta. This is source-level behavior, not an executed PostgreSQL test.
- Guests may browse catalog positions but cannot submit moves, request hints, or receive rated results; these actions require sign-in. Hints are non-move clues, capped at three per attempt; attempt starts are capped at 20 per user/puzzle/hour. History is private through a service-role-only RPC. The old `/solve` endpoint returns 410.
- The CC0 catalog JSON and SQL seed contain solution lines in the repository, and source URLs are public. The new controls limit application/API exposure but cannot provide solution confidentiality or cheat-resistant puzzle ratings to repository/source readers.
- The runner's final `apply_online_game_action` definition is the K-factor function from `fix_matchmaking_and_seed_puzzles.sql`; it is not the fixed-delta helper from `src/lib/rating.ts`.
- No custom App Router `error.tsx`, `loading.tsx`, or `not-found.tsx` files were found. Existing route pages implement local loading/error handling inconsistently.
- The checked-in `server/socket.js` holds separate game, queue, and timer state in process memory and is not connected to the active HTTP flow.

### Inferred architectural conclusions

- Supabase Realtime plus persisted game state and polling is a reasonable MVP synchronization design at current scale, provided the HTTP/database path remains authoritative. It does not provide authoritative clocks, timeout adjudication, idempotent sequenced actions, or complete reconnection semantics by itself.
- `FOR UPDATE SKIP LOCKED` on a matchmaking candidate is not sufficient to guarantee one active game per player across matchmaking, direct invitations, and shareable challenges. The checked-in SQL does not apply the same player-level lock or active-game check across all these paths.
- A successful build, unit tests, and source-level RLS definitions cannot establish that the current deployed database has those migrations, privileges, policies, or Realtime publication membership.

## 3. Incorrect findings corrected

1. **Puzzle count:** the previous audit said four seed FENs were invalid. Read-only validation of all ten `schema.sql` rows found **seven invalid positions**: four have an invalid `A` piece and three have an overfull FEN rank. IDs `...0001` and `...0002` have valid mate-in-one lines; ID `...0009` accepts a legal `Bc5` line but has not been verified as a correct tactic. The compatibility seed re-inserts only IDs 1 and 2 with `ON CONFLICT DO NOTHING`, so it does not repair other rows. A new migration now deactivates those legacy rows and inserts 100 locally verified records, but no database has been migrated.
2. **Stockfish-web license:** the earlier audit cited `package.json`'s `AGPL-3.0-or-later` value but missed that the checked-in `LICENSE` says GNU GPL version 3. The npm package metadata still declares AGPL-3.0-or-later. This is an upstream discrepancy; neither value should be treated as the sole license until clarified. Lila remains AGPL-3.0-or-later, Chessground GPL-3.0-or-later, and the stockfish.js repository GPL-3.0.
3. **Fixed rating helper:** `src/lib/rating.ts` implements the intended +8/-8/draw 0/floor 0 helper, but there are no call sites. It is not the online rating authority.
4. **SQL rating behavior:** the base `schema.sql` function and final runner-installed function use K-factor Elo; the intervening `player_intelligence.sql` function uses fixed deltas and maintains per-format/history tables. The last function omits the intermediate `rated = false` guard and does not maintain those per-format/history tables.
5. **Invitation and puzzle tests:** the local suite now passes 64 tests, including eight focused puzzle API tests. Invitation and puzzle API tests use mocked Supabase; they do not prove SQL/RLS, acceptance idempotency against PostgreSQL, successful game loading, or Realtime across two real accounts.
6. **Production build:** the first rerun exposed a TypeScript helper-scope error in the puzzle route after the latest edits. The helper was moved to module scope; the final build and standalone TypeScript check now pass.
7. **Production readiness database claims:** previous Supabase observations in `PRODUCTION_READINESS.md` are historical, not confirmed current state. This revalidation did not query Supabase.
8. **Preferences privacy:** source grants exclude `profiles.preferences` and use `user_preferences` owner policies. Do not retain or repeat any unsupported claim that the checked-in core policy publicly exposes that field.

## 4. Missing analysis discovered

### Frontend

- Auth and localization use React context; most other state is local component/page state. No shared server-state/query layer was identified.
- The root document starts with `lang="en"`; Arabic direction is applied client-side. Full translation coverage, first-paint RTL, logical layout behavior, keyboard interaction, screen-reader support, and route-by-route responsive QA remain unverified.
- No custom route-level error/loading/not-found boundaries were found. Local states exist, but consistency and recovery behavior vary.
- All 37 current ESLint warnings are genuine unused bindings. They are harmless in isolation at runtime but identify dead UI state/imports, including unused booking `step` state and unused invitation loading state. They should be wired or removed with the related feature—not blanket-suppressed.

| File/surface | Warning count | Assessment |
|---|---:|---|
| `src/app/classroom/[sessionId]/page.tsx` | 3 | Unused icon imports; no direct runtime impact. |
| `src/app/learn/[lessonId]/page.tsx` | 4 | Unused icon imports; no direct runtime impact. |
| `src/app/learn/page.tsx` | 3 | Unused icons plus unused translation binding; possible localization/cleanup gap. |
| `src/app/live/[streamId]/page.tsx` | 2 | Unused icon imports. |
| `src/app/live/page.tsx` | 4 | Unused icon imports. |
| `src/app/page.tsx` | 1 | Unused icon import. |
| `src/app/sessions/book/page.tsx` | 8 | Unused icons and dead `step`/`setStep` state; suggests unfinished booking flow. |
| `src/app/sessions/history/page.tsx` | 4 | Unused hook and icon imports. |
| `src/app/sessions/page.tsx` | 4 | Unused icon imports. |
| `src/components/ChessBoard.tsx` | 2 | Unused icon imports. |
| `src/components/PlayAFriendModal.tsx` | 2 | Unused invitation loading state; the UI has no active loading indicator for that state. |
| **Total** | **37** | All are `@typescript-eslint/no-unused-vars`; lint has zero errors. |

### Backend and API

Puzzle routes now provide authenticated attempt start, move/hint, explanation, and history operations; direct solve is retired with HTTP 410. Focused API tests mock Supabase and cover authorization, malformed fields, hint caps/leakage, correct/incorrect moves, and explanation gating. SQL locking, effective PostgREST privileges, and cross-session flows remain untested. The rest of the application still has no shared API-schema validation or rate-limiting layer; username search and invitation/challenge creation need separate abuse controls.

### Database and migrations

- No live staging schema, RLS policy, table/column grant, role membership, function ACL, or catalog data was queried. The local schema source defines legacy `puzzle_progress` with owner-scoped reads and revokes authenticated writes; direct source search found no runtime consumer beyond the exported TypeScript interface. The new flow stores attempts in `puzzle_attempts`; it leaves legacy progress untouched. Confirm whether external clients/deployed code still consume it before any future deprecation.
- `verified_puzzles_seed.sql` adds catalog columns, creates a unique `(source, source_id)` index, sets every existing puzzle `is_active = false`, then upserts the catalog. Rows are not deleted, but old/non-catalog puzzles become inactive. Preflight duplicate identities, current active rows and compatibility consumers. Rerunning repeats this global deactivation.
- `puzzle_security_and_progress.sql` uses `CREATE TABLE IF NOT EXISTS`; it will not repair an incompatible pre-existing `puzzle_ratings` or `puzzle_attempts` shape. It enables RLS without end-user policies and grants direct table access/RPC execution to `service_role`; the public role behavior still depends on effective grants and inherited role membership. The seed/security files explicitly revoke table and sensitive-column access, but only staging catalog queries using `has_table_privilege`, `has_column_privilege` and `has_function_privilege` can establish effective privileges.
- Neither migration contains destructive `DROP` statements. The catalog seed does perform a broad `UPDATE` that deactivates all puzzle rows, and its upsert can replace catalog fields. A transaction rollback protects pre-commit failures; after commit, use the verified staging snapshot for recovery rather than an unreviewed inverse script.
- `player_intelligence.sql` creates `player_ratings`, `rating_history`, `achievements`, `player_achievements`, and `opening_statistics` without explicit RLS enablement or role grants/policies. Effective access cannot be concluded from this SQL alone; inspect target `relrowsecurity`, table grants, policies, and default privileges.
- That intermediate file grants `authenticated` execution on a `SECURITY DEFINER` action RPC which accepts `p_actor_id` without checking it against `auth.uid()`. The later migration revokes that grant and grants `service_role` only. Since the canonical runner executes all files in one transaction, the intermediate grant is not committed if that full runner succeeds. Partial/manual application and actual deployed grants still need verification.
- `schema.sql` defines profile creation via an `auth.users` trigger and leaderboard synchronization on profile insert and updates. Trigger definitions use `SECURITY DEFINER` with pinned `search_path`; live trigger state was not queried.
- Game history has two representations (`games.moves` JSONB and `game_moves` rows); the current action RPC writes the JSONB representation. A canonical source and migration invariant are needed before analysis/history features rely on both.
- The SQL runner lacks migration version tracking; reruns can replace function behavior even if `CREATE ... IF NOT EXISTS` makes table statements appear idempotent.

### Realtime and game lifecycle

- Direct invite acceptance takes a global advisory lock and checks active games, but matchmaking does not take this lock; shareable challenge acceptance locks only the challenge row and has no active-game check. This leaves both races between paths and multiple concurrent challenge rows for one player.
- Matchmaking validates time control and has a one-row-per-user queue primary key, but has no rating band/widening, queue TTL, stale cleanup, or active-game guard. It deletes the caller's prior row at join, including a prior `matched` row, and writes matched game ratings as hard-coded 200 rather than current profile ratings.
- Direct-invitation acceptance's lock is therefore not a global invariant. PostgreSQL concurrency tests must cover join/join, join/cancel, invitation/matchmaking, and challenge/matchmaking interleavings.
- Online clocks, durable draw offers, a sequenced/idempotent game-action log, timeouts, abandonment policy, and rematch are absent from the active web path.
- Direct messaging uses polling; a profile `online_status` column exists but no heartbeat/expiry lifecycle was found.

### Chess, product and SaaS

- The prior `/step` endpoint returned expected SAN moves to unauthenticated callers, and the previous page queried solution-bearing `explanation` using the public client. The current local flow removes those response paths and gates notes on a solved attempt. The additive migration restricts direct grants and establishes private attempt/rating tables, but it has not been applied. Since the CC0 solution catalog is checked in and source URLs are public, the remaining risk is content discoverability and rating abuse beyond per-account limits, not API response leakage.
- `isLegalPuzzleSolution` verifies that moves parse and are legal. It does not establish that the line is best or tactically correct; puzzle quality requires a verified source or engine/content review.
- Online game completion ratings have the conflicts listed above. Tournament UI may mark an event as rated, but tournament pairings/results and rated-result processing are not implemented.
- Subscription/billing, entitlements, general notifications, abuse reports, and complete moderation are absent. The admin route is a role-gated placeholder; session/coach pages use static or local state. Do not represent these as production workflows.
- The README says the 99,169,054-byte Stockfish WASM is copied to `public/stockfish/`. This creates a substantial first-download/performance and distribution/license concern; the build succeeds but does not measure user-perceived engine download or production CDN behavior.

## 5. Open-source research revalidation

Repository existence, README/license metadata, relevant package or root structure, and most recent public commit were checked on 2026-12-12. These timestamps are point-in-time evidence, not a maintenance guarantee.

| Repository | Verified purpose / status | License and Chess Arena relevance |
|---|---|---|
| [lichess-org/lila](https://github.com/lichess-org/lila) | Active full chess server; current README identifies Scala 3, modified Play 2.8/Liplay, scalachess, MongoDB, Redis-backed separate WebSocket service, and Stockfish/fishnet analysis. Latest observed commit: 2026-12-12. | AGPL-3.0-or-later. Valuable modular-monolith and domain-boundary reference; not a practical direct transplant to Next/Supabase. |
| [lichess-org/chessground](https://github.com/lichess-org/chessground) | Board interaction/rendering library, not a chess rules engine; README documents mobile, premoves, FEN, drawing, and configuration. Latest observed commit: 2026-10-20. | GPL-3.0-or-later; README explicitly describes source-release implications for a combined website. Keep current `react-chessboard` unless licensing is approved. |
| [lichess-org/stockfish.js](https://github.com/lichess-org/stockfish.js) | JS/WASM Stockfish project; `Readme.md` calls it passively maintained, says browser-support bug fixes continue, and points active development to `stockfish-web`. `package.json` is v10.0.2, declares no npm dependencies, and packages JS/WASM entrypoints. Latest observed commit: 2026-02-08; GitHub lists default branch `ddugovic`. | GPL-3.0. Not the installed package (`stockfish` 19.0.1); no reason to switch solely based on repository similarity. |
| [lichess-org/stockfish-web](https://github.com/lichess-org/stockfish-web) | Emscripten/`build.py` tooling with patches and multiple Stockfish targets; README says it is optimized for Lichess and not straightforward to consume. `package.json` v0.6.1 lists only TypeScript and `@types/node` as dev dependencies. Latest observed commit: 2026-12-02. | **Unresolved conflict:** repository `LICENSE` is GPL-3.0; `package.json` declares AGPL-3.0-or-later. Resolve upstream/legal interpretation before reuse. |
| [amiwrpremium/eye-on-chess](https://github.com/amiwrpremium/eye-on-chess) | MIT-licensed monorepo. Current package metadata shows Next 14/React 18/Chessground/Zustand web, and Fastify 5/Prisma 6/Socket.IO API with PostgreSQL/Redis ecosystem. Latest observed commit: 2026-04-01. | Root MIT license does not relicense dependencies such as Chessground/Stockfish. Use as an architecture reference only; inspect the full dependency and asset license tree before reuse. |

Chess Arena direct-license observations remain: Stockfish 19.0.1 is GPL-3.0 and copied as a public asset; `chess.js` is BSD-2-Clause; `react-chessboard` is MIT. The repository has no root `LICENSE`, and its README's “Commercial use only” statement does not override third-party license terms. A lockfile-derived SBOM and legal review are still release gates.

## 6. Updated critical issue priorities

The puzzle-content priority now means the legacy seeds remain unsafe until both forward migrations are applied and verified on staging. It is not a claim that the new local catalog failed validation. The eight focused puzzle API tests use mocks; they do not prove SQL behavior or the separate invitation end-to-end flow.

| Priority | Finding | Evidence / consequence |
|---|---|---|
| P0 — release gate | Effective RLS/grants on five player-intelligence tables and final `apply_online_game_action` privileges are unknown. | Source omission and intermediate authenticated grant; validate the actual target database before release. |
| P0 — release gate | Rating rules conflict with required fixed +8/-8/draw 0. | Final runner function uses K-factor Elo, lacks `rated=false` guard, leaves per-format/history data stale, and helper has no call site. |
| P1 — staging gate | Legacy puzzle seed integrity and target migration state are unresolved. | Seven of ten legacy seed FENs invalid; the separate 100-row catalog is locally valid but neither catalog nor security migration is applied. |
| P1 — competitive-product limitation | Puzzle solutions are not confidential from repository/source readers. | The source is CC0 and the catalog/SQL containing solution lines is checked in; API controls cannot make puzzle ratings cheat-resistant. |
| P1 — staging gate | Puzzle database permissions and transactional rating/history behavior are unverified. | Source now has authenticated API gates, explicit table/column revokes in both relevant SQL files, and service-only RPCs; staging must confirm effective grants, RLS, idempotency, and rating floor. |
| P1 — core reliability | No shared active-game lock/check across matchmaking, direct invitation, and shareable challenge paths. | Source has path-specific locks and missing guards; duplicate concurrent active games are possible. |
| P1 — core reliability | Friend invitation lifecycle is not verified end-to-end. | Invitation API tests are mocked; no actual two-account acceptance/game-load/Realtime proof. |
| P1 — deployment gate | Current migration state and policy set are unknown; legacy invitation SQL exists outside the canonical runner. | Historical Supabase findings may be stale; inspect a protected staging copy and apply no fragments blindly. |
| P1 — security if exposed | Legacy Socket.IO service has separate in-memory game state and missing participant checks in move/resign/draw handlers. | Not the active web path; do not deploy/expose it as a fallback without redesign. |
| P2 — product completeness | Online clocks/draws/reconnect lifecycle; tournaments; lessons/progress; billing/entitlements; moderation; presence; full i18n/a11y are incomplete or absent. | Existing pages do not establish complete backend workflows. |

## 7. Updated architecture recommendations

1. Preserve the current Next.js/Supabase modular monolith, repository, accounts, data, and deployment. No rewrite, microservice split, database reset, or unrequested infrastructure change is justified.
2. Before any database work, capture a non-production staging clone, identify applied migrations and effective roles/policies, and establish recoverable backups. Do not apply the whole runner or individual SQL files to production based on this report.
3. Define one final game-completion transaction for the product's fixed rating policy, rated/unrated behavior, profile and per-format aggregates, history uniqueness, and game result idempotency. Validate old and null ratings before any backfill.
4. Preserve the verified 100-record catalog; apply its catalog and security migrations only on staging after schema review. Verify public-column grants, private attempt tables, server-authoritative moves, attempt caps, rating/history idempotency, and the zero floor. Keep the public-source anti-cheat limitation explicit and human-review all coaching notes.
5. Create one database-level active-game invariant shared by matchmaking, direct invitations, and shareable challenges. Serialize by player or use an enforceable active-game constraint; retain each path's atomic game creation and queue/invitation/challenge state transition.
6. Keep online move validation and game state server-authoritative. Add version/sequence and idempotency semantics, server-timestamp clock state, timeout adjudication, and durable recovery only as focused follow-on work.
7. Enable explicit RLS and least-privilege grants for every public table. Bind security-definer actions to authenticated identity or restrict them to a trusted server role; verify effective grants after the complete transaction.
8. Continue using Realtime as a notification layer over authoritative database state with polling/reload recovery. Do not make the legacy Socket.IO process the source of truth.
9. Keep billing, learning, tournament, and moderation work as future product modules in the monolith until real usage justifies separate services. Choose subscriptions/entitlements only after business and legal requirements are agreed.

## 8. Updated implementation roadmap

The local verified-puzzle catalog and puzzle security/rating/history source changes are implemented. The staging runbook is documented, but no production/staging access or migration execution occurred.

1. **Before implementation:** confirm permission to proceed; obtain staging access/backup evidence; inspect deployed migration, RLS, table grants, RPC grants, Realtime publication, and actual puzzle/invitation records. Do not disclose credentials in reports.
2. **Puzzle staging gate:** inspect target schema and applied history; on an isolated staging copy apply `verified_puzzles_seed.sql` followed by `puzzle_security_and_progress.sql`; verify exact 100 active/verified rows, grants/RLS, authenticated attempt flow, hint cap, rating deltas/floor, retries, history isolation, and explanation gating. Do not execute the full migration runner without reviewing its unrelated SQL.
3. **Correctness/security:** align the separate online-game rating contract; validate/backfill existing game ratings safely; make all game-creation paths enforce one active-game rule; verify least privilege.
4. **Integration testing:** use two real staging accounts to test invite send/accept/decline/cancel/expiry and exact game navigation; test duplicate actions, reconnect, concurrent invite/matchmaking/challenge acceptance, unauthorized access, and Realtime loss/recovery.
5. **Reliability:** settle canonical move history; add action version/idempotency and authoritative clocks/draw/abandon/rematch lifecycle; add queue TTL, widening rating window, cancellation semantics, and atomic matching tests.
6. **Product readiness:** complete translation/RTL/accessibility and route error/loading patterns; replace mock/static learning, coaching, and live surfaces only when those products are approved; implement tournaments, billing, entitlements, notifications, and moderation as separate scoped increments.
7. **Release gates:** dependency/license SBOM and legal review; staging browser/device/accessibility tests; load/performance checks for Realtime, polling, and 94.5 MiB Stockfish WASM delivery; deployment and rollback verification.

## 9. Remaining unknowns

- Whether an isolated remote staging Supabase project exists, its project reference/identity, current schema and migration state, or whether a recoverable snapshot has been tested. Workspace inspection found no linked Supabase project/config/CLI; `.env.local` was not opened and no database connection was attempted.
- Effective staging privileges (including inherited role memberships), existing column grants, existing function overloads/ACLs, pre-existing puzzle table duplicates, and whether `puzzle_ratings` or `puzzle_attempts` already exist with compatible definitions.
- Whether any external client or deployed version still reads/writes `puzzle_progress`; the current repository has no runtime consumer beyond its TypeScript interface.
- Current deployed Supabase schema, migration history, constraints, indexes, functions, triggers, RLS policies, table grants/default privileges, and RPC `EXECUTE` rights.
- Whether `game_invitations`, `shareable_game_challenges`, games, and puzzle seeds currently exist in the target database, and their actual row contents. The locally generated puzzle migration has not been executed.
- Whether the `supabase_realtime` publication includes relevant game/invitation tables and what live account-to-account behavior is observed.
- Whether the legacy Socket.IO process is configured or reachable in any deployment. Source and README say it is separate and not connected to the web flow; deployment configuration was not inspected against a live host.
- Production environment variable correctness, email delivery/rate limits, Vercel/Supabase settings, backups/PITR, monitoring, and rollback readiness. No secrets or environment values were inspected or changed.
- Production load, Supabase quotas, API abuse rates, WebAssembly transfer/CDN behavior, accessibility coverage, and Arabic/French/English translation completeness.
- Full direct/transitive dependency SBOM, bundled asset provenance, and legal interpretation of GPL obligations for the deployed business model.
- Whether puzzle `...0009` is a useful tactic requires engine/content review; this report establishes only that its FEN parses and `Bc5` is legal.

## 10. Final readiness assessment

**Not certified for production competitive play or staging readiness.** The application source closes the known pre-solve API disclosure paths and adds idempotent rating/history logic, but the SQL migration and effective privileges have not been tested against PostgreSQL. The 100-puzzle content is public CC0 source material checked into the repository, so the rating is not cheat-resistant. Apply both puzzle migrations only on a protected staging copy, verify grants/RLS and all 100 active rows, test real user journeys and concurrent retries, and complete the unrelated multiplayer invariants before calling the platform production-ready.

## Follow-up milestone: verified puzzle catalog

- The source database was streamed and parsed locally: 6,217,718 rows, SHA-256 `5ca83388981ff2f480ebc2e18f532bef820ec89312ec0583cd5c19a9d52ef12a`, source license CC0-1.0.
- The generated catalog contains exactly 100 records: 25 Easy, 25 Medium, 25 Hard, and 25 Expert. All stored lines replay legally, stored SAN matches UCI, source IDs/URLs/CC0 attribution are present, duplicate IDs/positions are zero, mate-tagged lines end in checkmate, and Stockfish 19.0.1 depth 16 confirms every first move.
- The migration `sql/verified_puzzles_seed.sql` is forward-only and deactivates legacy rows without deleting them. `sql/puzzle_security_and_progress.sql` follows it and creates private puzzle rating/attempt state while restricting public puzzle columns. Both are included in `scripts/migrate.js`, but were **not run**. Actual database state is unknown.
- The Lichess dataset has no author-written coaching explanations. The stored explanation text is mechanically derived from source themes and the recorded line; it is provenance/solution context, not human-reviewed pedagogical commentary. Do not claim authored explanations have been verified.
- The UI selects only public catalog metadata. Authenticated attempts use server-stored FEN/index, move validation stays server-side, hints are non-move clues capped at three, and attempt starts are capped at 20 per puzzle per hour. The legacy direct solve route returns 410; explanation access requires a solved attempt. These changes are not effective until the migration is verified on staging.
- A read-only review of the unchanged catalog found 100/100 stored first-move metadata matches and an opponent reply in every source line. All 100 notes are generated from source themes and line text; none is human-reviewed coaching content. The UI presents available engine evidence but does not claim that every response is best or that the tactical rationale has been explained.
- Because the CC0 catalog and its solutions are checked into the repository and source pages are public, API-level controls cannot prevent repository/source readers from retrieving solutions. Treat puzzle rating as personal progression, not competitive anti-cheat rating.

## Validation and safety record

- `npm run build`: passed on 2026-12-12 using Next.js 16.4.5; TypeScript and static page generation completed. The first run exposed a helper-scope type error in the puzzle route; that was corrected, and the final build passed.
- Focused puzzle API tests: 8 passed with mocked Supabase, including authorization, malicious payload rejection, repeated hint cap/no solution fields, correct/incorrect moves, and post-solve explanation access. These tests do not execute SQL or prove a complete user flow.
- Full local Jest suite: 64 tests passed in 10 suites. Invitation and puzzle API tests use mocks and do not prove a live database or two-account flow.
- `npx tsc --noEmit`: passed. Targeted ESLint on the changed puzzle page and API handlers passed with no warnings. The earlier full lint had 37 unused-variable warnings; full lint was not rerun in this follow-up.
- `node scripts/puzzle-pipeline.mjs curate` passed its 100-record gates; `npm run puzzles:validate` independently reported 100 valid, 0 invalid, 0 duplicates, 0 missing attribution, and 100 Stockfish-confirmed first moves.
- Local application source, the migration runner, generated JSON/SQL/report, and audit/readiness documentation were changed. No Supabase query, migration execution, production data change, credential inspection, auth change, or deployment was performed.
