# Chess Arena Architecture Audit

## Executive assessment

Chess Arena is an existing Next.js/Supabase application, not a blank slate. Preserve the current repository, Vercel deployment, Supabase project, user accounts, and data. The safest direction is to keep the current modular monolith and strengthen its database contracts and user-facing flows in small, reversible steps; a rewrite or a microservice split is not justified by the code reviewed.

The core already has useful foundations: Supabase Auth, participant-checked game APIs, server-side legal move validation, transaction-backed game actions, row-level security, realtime notifications for game/invitation rows, a working local chess engine, and authenticated friend challenges. It is not yet a complete competitive chess service. The highest-risk findings are:

1. **Rating logic is contradictory.** The current browser/helper rule is fixed +8/-8/draw 0, but the migration runner finishes by replacing the game action RPC with K-factor Elo. The per-format ratings/history created by the preceding migration are then not updated by that final RPC.
2. **Legacy puzzle seeds are invalid; a verified replacement and security follow-up are generated but unapplied.** Seven of ten rows in `schema.sql` fail FEN parsing: four contain the invalid piece `A`, and three have a rank with too many squares. A 100-record Lichess CC0 catalog and a separate security/progress migration are in the canonical runner. The local flow now requires authentication for move validation, uses progressive non-move hints, stores attempts, and applies idempotent terminal rating changes; public database grants exclude solution and explanation columns after both puzzle migrations run. No database was queried or changed, so deployed schema, privileges, and catalog state remain unknown. The source catalog and solution lines are checked into the repository and public CC0 source, so this is not cheat-proof competition.
3. **Matchmaking has no rating band, widening window, queue expiry, or active-game exclusion.** The current queue is database-backed and selects/locks a candidate, but it does not implement the requested matching policy.
4. **The separate Socket.IO server is not the online game transport.** It is an in-memory implementation and should remain disabled/unadvertised until it is redesigned or removed from the deployment path.
5. **Some advertised routes are presentations rather than persisted products.** Live streams are mock data; learning content is generated from templates; lesson booking is local state.
6. **Database exposure is not established by source review alone.** `player_intelligence.sql` creates five public-schema tables without explicit RLS/revoke/grant policy. The final function privilege is service-role-only when the canonical runner completes, but the intermediate intelligence migration grants it to `authenticated`. Effective deployed privileges and RLS were not queried; verify them on a protected staging copy before release.
7. **Game creation paths are not coordinated by one active-game invariant.** Direct invitation acceptance has an advisory lock and active-game check, but matchmaking and shareable-challenge acceptance do not share that lock or check. These paths can create multiple active games for the same player.
8. **Puzzle solution disclosure was mitigated locally, but staging and source-distribution limits remain.** The previous step endpoint returned expected SAN moves to unauthenticated callers, and the page selected solution-bearing `explanation` from the public client. The new flow authenticates attempt/move/hint requests, stores server-side state, limits hints to three per attempt and attempts to twenty per puzzle per hour, removes the client-supplied completion endpoint, and returns solution notes only after a solved attempt. The new migration revokes public access to `solution_moves` and `explanation`. None of this is verified against the deployed database; the public CC0 catalog and solution-bearing SQL/JSON remain in the repository, so puzzle rating is not a cheat-resistant competitive rating.

No Supabase query, migration, production data change, or infrastructure change was performed for this audit.

## Scope and evidence standard

This report reviews repository source, package metadata, SQL migrations, and the existing readiness checklist. It does **not** claim that the checked-in SQL exactly matches the current Supabase schema or policies. Historical database observations below are explicitly attributed to the readiness checklist and may now be stale.

External product research uses official Lichess and Chess.com public feature/help pages. Open-source findings use each named repository's current public README, LICENSE/package metadata, and top-level source structure as retrieved during this review. License notes are engineering guidance, not legal advice. A full transitive dependency SBOM and legal review remain release gates.

## Repository and runtime map

| Layer | Current implementation | Evidence |
|---|---|---|
| Web application | Next.js App Router, React, TypeScript, Tailwind CSS | [package.json](package.json), [src/app/](src/app/) |
| Authentication | Supabase Auth via browser and cookie-aware server clients | [src/lib/auth/index.tsx](src/lib/auth/index.tsx), [src/lib/supabase/client.ts](src/lib/supabase/client.ts), [src/lib/supabase/server.ts](src/lib/supabase/server.ts) |
| Data and backend | Supabase PostgreSQL, RLS, SQL RPCs, Next.js route handlers; a service-role client is server-only | [src/lib/supabase/admin.ts](src/lib/supabase/admin.ts), [src/app/api/](src/app/api/), [sql/](sql/) |
| Chess rules | `chess.js` and the local `GameEngine` wrapper | [src/lib/chess/game.ts](src/lib/chess/game.ts), [src/app/api/games/[gameId]/route.ts](src/app/api/games/[gameId]/route.ts) |
| Board UI | `react-chessboard` with app-specific `ChessBoard` component | [src/components/ChessBoard.tsx](src/components/ChessBoard.tsx) |
| Computer opponent | Stockfish 19 WASM in a browser worker; separate local bot profiles and saved local bot history | [src/lib/chess/stockfishClient.ts](src/lib/chess/stockfishClient.ts), [src/lib/chess/botGameHistory.ts](src/lib/chess/botGameHistory.ts), [scripts/copy-stockfish.mjs](scripts/copy-stockfish.mjs) |
| Online games | HTTP game API + transactional SQL RPC; client refreshes on Supabase row changes and polls as fallback | [src/app/api/games/[gameId]/route.ts](src/app/api/games/[gameId]/route.ts), [src/app/game/[gameId]/page.tsx](src/app/game/[gameId]/page.tsx) |
| Matchmaking | Authenticated API invokes SQL queue functions; the play page polls queue status | [src/app/api/matchmaking/route.ts](src/app/api/matchmaking/route.ts), [sql/schema.sql](sql/schema.sql) |
| Legacy realtime service | Standalone Socket.IO process with in-memory game and queue state; not connected to the web game flow | [server/socket.js](server/socket.js), [README.md](README.md) |
| Tests and checks | Jest, TypeScript, ESLint; no repository `.github/workflows` CI configuration was found in the prior inventory | [package.json](package.json), [__tests__/](__tests__/) |
| Deploy/configuration | README documents Vercel + Supabase and private server credentials; no deployment change was made | [README.md](README.md), [.env.example](.env.example) |

### Main route inventory

The application has real surfaces for `/play`, `/game/[gameId]`, `/games`, `/leaderboard`, `/puzzles`, `/social`, `/profile/[username]`, `/settings`, `/tournaments`, `/clubs`, `/sessions`, `/live`, `/learn`, `/classroom/[sessionId]`, `/play/challenge/[challengeId]`, and `/admin/dashboard`. Presence of a page is not evidence that the underlying feature is complete; current status is classified below.

### Key source locations

- Server/browser Supabase client boundaries: [server client](src/lib/supabase/server.ts#L4), [admin client](src/lib/supabase/admin.ts#L3), [browser client](src/lib/supabase/client.ts#L17).
- Authenticated game read/action routes and server-side move checks: [game API GET](src/app/api/games/[gameId]/route.ts#L36), [game API POST](src/app/api/games/[gameId]/route.ts#L97); the client subscribes and polls at [game page](src/app/game/[gameId]/page.tsx#L86).
- Transaction-backed game action and row lock: [initial RPC](sql/schema.sql#L94), [final migration RPC](sql/fix_matchmaking_and_seed_puzzles.sql#L65).
- Current matchmaking candidate selection: [join RPC](sql/schema.sql#L1125), [queue lock](sql/schema.sql#L1153), [authenticated API](src/app/api/matchmaking/route.ts#L13).
- Invitation persistence/acceptance: [send RPC](sql/game_invitations.sql#L57), [respond RPC](sql/game_invitations.sql#L164), [API send](src/app/api/invitations/route.ts#L128), [API accept/navigation id](src/app/api/invitations/route.ts#L201).
- Rating implementations and migration order: [fixed helper](src/lib/rating.ts#L12), [per-format fixed-delta RPC](sql/player_intelligence.sql#L100), [later K-factor RPC](sql/fix_matchmaking_and_seed_puzzles.sql#L65), [runner order](scripts/migrate.js#L16).
- Malformed puzzle seed rows: [puzzle table and seed block](sql/schema.sql#L312), [invalid FEN row](sql/schema.sql#L342).
- Mock/generated product surfaces: [mock live streams](src/app/live/page.tsx#L19), [generated lessons](src/app/learn/[lessonId]/page.tsx#L61), [local-only booking confirmation](src/app/sessions/book/page.tsx#L16).

## Feature status and evidence

**Status meanings:** Working = source contains a coherent path; Partial = core exists but important product/reliability requirements remain; Frontend-only = interaction is not backed by durable service state; Missing = no implemented module found; Unverified = requires live/staging checks.

| Feature | Status | Evidence and assessment |
|---|---|---|
| Authentication | Partial / unverified | Supabase sign-up, login, reset, and update routes exist. Real email delivery, redirects, expired links, provider rate limits, and session boundaries need staging tests. Server routes call `auth.getUser()` rather than trusting a client-supplied user id. |
| Profiles and preferences | Partial | Profiles and private `user_preferences` exist; public profile fields and owner-only preference access are implemented. The prior readiness record noted existing auth accounts without profile rows, which can break foreign-key-backed matchmaking/invitation creation. |
| Local chess and bots | Working for local play | `GameEngine`, legal-move controls, undo, promotion, and in-browser Stockfish worker are present. This is independent of online game state and is a valuable feature to preserve. |
| Online game moves | Partial | The API authenticates, checks participant and side-to-move, replays persisted moves, validates the requested move with `chess.js`, then invokes `apply_online_game_action`. SQL locks the game row and checks its expected FEN before accepting the action. This is an appropriate MVP authority boundary, subject to database migration and concurrency testing. |
| Online game clocks | Missing | The web game schema/API does not maintain authoritative remaining time or clock start/turn state. Local bot clocks do not constitute an online clock. |
| Draw offers | Missing in web path | No draw-offer action or durable offer state exists in the web game API. The isolated socket file has draw-related handlers, but that is not an integrated or durable implementation. |
| Resignation and completion | Partial | Resignation and completed-game state are handled through the transactional SQL RPC. Checkmate/stalemate/draw detection comes from the server's `chess.js` position. Reconnection, timeout adjudication, abandoned-game cleanup, and retry behavior need staging tests. |
| Matchmaking | Partial | Database RPC plus cancellation and authenticated status reads exist. The matcher currently filters only by time control, does not widen rating bands or expire queue rows, and does not check whether a player already has an active game. More race testing is needed even though candidate selection uses `FOR UPDATE SKIP LOCKED`. |
| Friend requests and profiles | Partial | Supabase-backed social/profile flows exist. Blocking is represented in friendship rows and is checked by the direct-message RPC. Verify all reject/block transition cases with two authenticated staging accounts. |
| Play-a-friend invitations | Partial, implementation present | Invitation SQL validates game mode/time-control/color, stores a ten-minute pending invitation, and creates the game on acceptance in the response RPC; repeat acceptance returns the existing game id. The API returns that id for navigation. Missing-profile handling now surfaces an actionable server response. These database-dependent paths still need cross-account staging verification. |
| Game history and PGN | Partial | Games store PGN and a JSONB move list; game history surfaces exist. A separate `game_moves` table also exists, but the current online game RPC writes the JSONB list and does not insert move rows, so there are competing persistence representations. |
| Ratings | Broken/inconsistent | The client helper says fixed +8/-8/draw 0 with a zero floor, but the final SQL function in the migration order uses K-factor Elo. See the dedicated rating section. |
| Puzzles | Partial / migration and staging verification required | The active verified catalog has 100 locally validated rows. Current local code requires sign-in for moves/hints, validates moves from server-held attempt state, and uses an atomic rating/history RPC; public DB roles are denied solution/explanation columns by the unapplied follow-up migration. The old direct solve route now returns 410. The public CC0 source and checked-in catalog remain discoverable, and all 100 generated explanations need human coaching review. |
| Learning and progress | Frontend-only | The index advertises 40 lessons and 800 quiz questions; `[lessonId]/page.tsx` programmatically creates lesson data from shared templates, including repeated generic question patterns. No lesson or lesson-progress tables were found. |
| Live streams | Frontend-only | `/live` renders a `MOCK_STREAMS` constant and hard-coded viewer/stream metadata. It must not be presented as live Chess Arena broadcasting. |
| Coaching and booking | Frontend-only | Booking stores a local `booked` flag and presents a successful scheduled lesson without a booking API/database record. |
| Tournaments | Partial | SQL supports creation, registration, participant capacity, invitation and accept/decline. Tournament creation and invite checks are backed by RPCs. Pairing generation, rounds, live game assignment, standings/results, and rated-result processing are not implemented. Tournament join locks its tournament row for capacity checks; this is a useful pattern to preserve. |
| Clubs | Partial | Public club discovery and database-backed create/join/leave RPCs exist. Owner transfer, private invitations, full role/moderation workflows, and club detail/discussion features are missing. |
| Direct messaging and notifications | Partial | Messages are restricted to accepted, non-blocked friends and have read receipts; UI refresh is polling-based. No general notifications table/service or moderation/reporting tables were found. |
| Subscription/billing | Missing | No Stripe/subscription/billing tables or service integration were found. Do not add feature gating until a product and billing decision is made. |
| Achievements/opening insights | Backend-only/partial, access policy unknown | `player_intelligence.sql` defines achievement, player-rating/history, and opening-statistics structures. The final game-completion RPC no longer maintains all of those records, so data can diverge. The migration does not explicitly enable RLS or set table grants/policies for these five tables; actual exposure depends on the deployed database's effective grants/default privileges and remains unverified. |
| Admin and moderation | Partial | An admin route exists with a role gate, but no complete verified user/game moderation, abuse reports, or audit workflows were established. |
| Localization and RTL | Partial | `en`, `fr`, and `ar` translations exist; Arabic sets document direction client-side. Many routes contain hard-coded strings, so translation coverage and first-paint RTL behavior are incomplete. |
| Accessibility/responsive behavior | Unverified | Some mobile checks are recorded in the readiness file, but there is no evidence of a complete route-by-route keyboard, screen-reader, reduced-motion, or touch audit. |

## Database architecture audit

### Objects defined in checked-in SQL

| Domain | Tables/objects | Current observations |
|---|---|---|
| Identity | `profiles`, `user_preferences` | Profile references `auth.users`; preferences are separated from public profile data. |
| Games | `games`, `game_moves` | `games` includes status/result, player ids, ratings, time control, FEN, PGN, JSONB moves and timestamps. No authoritative online clock columns or idempotency/action sequence are defined. JSONB moves and `game_moves` are overlapping stores. |
| Ratings/intelligence | `player_ratings`, `rating_history`, `achievements`, `player_achievements`, `opening_statistics` | Per-format/history model exists, but is not maintained by the last function installed by the migration runner. |
| Social | `friendships`, `direct_messages`, `game_invitations` | Friendships encode relationship/request states; messages are limited to accepted, non-blocked friends; invitation status includes pending, accepted, declined, expired, and cancelled. |
| Matchmaking | `matchmaking_queue` | Unique per-user queue row and database RPCs; no queue expiry/match rating interval/active-game constraint in the current matcher. |
| Puzzles/learning | `puzzles`, `puzzle_progress` | Puzzles and user progress exist. No lessons or lesson-progress schema found. |
| Events | `tournaments`, `tournament_players`, `tournament_invitations`, optional tournament-to-club relation | Registration and invitations exist; no rounds, pairings, standings, or tournament game assignments. |
| Clubs | `clubs`, `club_members` | Membership roles and create/join/leave RPCs exist; ownership transfer and private membership flows do not. |
| Challenges | `shareable_game_challenges` | Share-link challenge flow is separate from direct invitation; expiry and sign-in are documented. |
| Missing modules | — | No tables found for subscriptions/payments, general notifications, abuse reports/moderation, lessons/progress, or tournament rounds/pairings. |

### Constraints, security, and consistency

- The schema uses primary/foreign keys, unique constraints, selected status checks, and supporting indexes. `profiles.username` and club slug uniqueness exist; invitation and queue indexes support pending lookups.
- RLS is enabled for the core tables in `schema.sql`; profile/leaderboard/puzzle rows have public-read policies where intended, while preferences and messages have user-scoped policies. The original audit found an unauthenticated solution response in `/api/puzzles/[puzzleId]/step`; the follow-up source now authenticates attempts and returns no move strings. The unapplied puzzle security migration explicitly revokes table- and column-level access to `solution_moves` and `explanation`. `player_intelligence.sql` does not explicitly enable RLS or set grants/policies on `player_ratings`, `rating_history`, `achievements`, `player_achievements`, or `opening_statistics`; inspect effective deployed privileges before treating those tables as private.
- Security-definer functions generally pin `search_path` to `public, pg_temp`, but the staged grants are not uniformly safe when migrations are applied individually. `player_intelligence.sql` grants `apply_online_game_action` to `authenticated` even though the RPC accepts caller-supplied `p_actor_id` and does not compare it with `auth.uid()`. The canonical `scripts/migrate.js` runs the whole chain in one transaction and the later compatibility migration revokes that grant and grants only `service_role`; applying the intermediate SQL alone would leave the broader grant active. Verify effective `EXECUTE` privileges and do not apply migration fragments casually.
- `game_invitations.sql` is the canonical invitation migration. The excluded `fix_game_invitations.sql` compatibility script now mirrors it; use the guarded migration runner rather than applying both scripts manually.
- **Historical runner observation, superseded:** the original audit described a seven-file runner without a migration ledger. The current supported workflow is the Staging-pinned `scripts/migrate-staging.js` runner, which tracks ordered migrations and checksums. Use [`scripts/migrate/README.md`](scripts/migrate/README.md) for its current preflight and safety requirements; do not use this historical observation to configure migrations.
- `apply_online_game_action` writes `games.moves`/FEN/PGN and completion metadata atomically. It does not write `game_moves` rows. Pick one canonical move store or define a transactional dual-write invariant before building analysis/history on both.
- Tournament registration serializes capacity checks by locking the tournament row. That concurrency pattern is preferable to a separate client-side count/insert.
- The legacy source seeds puzzles before later SQL scripts run. The malformed FEN findings are migration-source defects; they do not prove which puzzle rows currently exist in production. The old compatibility seed only inserts/reasserts IDs `...0001` and `...0002` with `ON CONFLICT DO NOTHING`; the separate verified-catalog migration now deactivates legacy rows and inserts the preserved 100-record catalog. Neither puzzle migration has been executed.

### Historical database observations

The last recorded Supabase checks in [PRODUCTION_READINESS.md](PRODUCTION_READINESS.md) reported an existing `games` table missing columns required by matchmaking, some authenticated users without `profiles` rows, and an empty puzzle table before two curated puzzles were inserted. Those are historical notes, not a live check performed for this report. Reconfirm in a staging copy and preserve production data.

## Rating rules: required correction before competitive launch

The intended product rule from the brief is:

- Starting rating: 200.
- Win: +8.
- Loss: -8.
- Draw: 0.
- Rating floor: 0.

The web helper implements these constants in [src/lib/rating.ts](src/lib/rating.ts), but a repository search finds no call site for `applyFixedRating`; it is not the online-game rating authority. Both `schema.sql` and the final function in `fix_matchmaking_and_seed_puzzles.sql` use K-factor Elo; `player_intelligence.sql` is an intermediate replacement using fixed deltas and per-format/history tables. The migration runner finishes with the K-factor version, which updates only `profiles` and game rating-change fields. It also lacks the intermediate function's `rated = false` guard. Therefore unrated completed games can affect profile rating under the final function, and per-format/history records are not maintained by it.

There are additional default mismatches: the base profile and trigger default is 200, but the profile-backfill CTE and several online-game rating fallbacks use 1200. Matchmaking snapshots both players at hard-coded 200 rather than reading actual profile ratings; invitation/shareable-challenge paths use profile values with 1200 fallbacks. Avoid an ad-hoc production edit. First agree that 200/+8/-8 is authoritative, then make one forward-only migration that:

1. Updates the final RPC contract to the agreed rule.
2. Updates profile and per-format aggregates/history exactly once per game (guarded by game completion state and uniqueness).
3. Makes all rating reads use the intended aggregate/format consistently.
4. Adds tests for win/loss/draw, floor-at-zero, duplicate finalization, and simultaneous completion.
5. Is exercised against a restored staging copy before production rollout.

Do not reset ratings or rebuild history from incomplete data without an explicit reconciliation plan.

## Matchmaking and real-time assessment

### Matchmaking

Current SQL validates a supported time control, deletes the caller's existing queue row, selects the oldest queued opponent at exactly that time control using `FOR UPDATE SKIP LOCKED`, creates a game, and marks both queue rows matched. The route authenticates and validates the time control; the play page polls for status. The queue's primary key prevents two queue rows for one user, but the function can delete an already-matched row on a later join and does not check for an active game.

This is a good starting shape for a transaction, but it misses stated requirements:

- No rating-based initial band (~100 Elo) or gradual expansion.
- No queue expiry or stale-row cleanup.
- No shared active-game exclusion for either participant. Direct invitation acceptance takes an advisory lock and checks active games, but matchmaking does not take that lock and shareable-challenge acceptance neither checks active games nor coordinates with the other paths. A direct invitation can therefore race a queue/challenge acceptance; separate challenge rows can also be accepted concurrently for the same player.
- No configurable window/queue metadata to explain search progress.
- Simultaneous joins, cancellation-vs-match, profile gaps, and repeat requests still need database integration tests.

Recommended next step: preserve the RPC approach but add a single DB transaction contract with per-user serialization, a partial unique constraint or equivalent active-game invariant, an indexed queue by time control/status/rating/join time, explicit expiry, and retry-safe match IDs. Use trusted profile ratings only. Keep the two-player game insert and both queue transitions in the same transaction. Test interleavings against PostgreSQL, not mocks alone.

### Online game and realtime

Supabase Realtime plus a durable game row and HTTP action API is sufficient for an MVP at current scale. The page subscribes to game-row updates and polls every three seconds as a fallback. The server validates moves with `chess.js`, and SQL serializes state changes by row lock and stale-FEN comparison. This can provide reliable move recovery without introducing another service now.

Realtime row updates should be treated as **notifications to reload authoritative state**, not as the game event log. For a production competitive path, add an action sequence/version and idempotency key, reconnect by loading the current snapshot and missing actions, and test duplicate/out-of-order messages. Store clock state and adjudication on the server/database (initial/increment, active side, remaining time, last server timestamp); never trust a browser timer to decide timeout. Add durable draw-offer state, one-time game completion, abandonment policy, and a rematch flow only after the MVP transaction is stable.

The separate [server/socket.js](server/socket.js) maintains in-memory queues/games and timers; it cannot safely recover state across process restarts or horizontally scaled instances. Prior source review also found client-provided queue ratings, repeated timer risk, and incorrect move-history persistence. Do not wire it into production as-is. Either retire it or rebuild it around the same durable game/action authority before using it.

## Friends and invitation lifecycle

The direct-invitation design is mostly sound: validate and persist the selected game setup when sending; keep the invitation pending for ten minutes; on acceptance, transactionally create the game and associate it with the invitation; return an existing game for repeated accept; let the API return a `gameId` for navigation. This avoids orphaning a game before acceptance while ensuring an accepted invite has a concrete game. The missing-profile RPC error is now surfaced explicitly by the API.

Remaining work: staging test send/accept/decline/cancel/expiry across two accounts, duplicate responses, simultaneous accept/cancel, blocked relationships, no-profile accounts, and successful navigation to the exact game. Source wiring is present: the accept RPC returns the game id, the UI navigates to `/game/[gameId]`, and that page authorizes participants, reloads the durable game state and subscribes to row-change notifications with three-second polling fallback. Passing Jest tests do not establish this cross-account/database/realtime flow; the invitation API tests mock Supabase. The active-game advisory lock is local to direct invitation acceptance and does not protect matchmaking or shareable challenges. Define whether a pending invitation is allowed to be re-sent after decline/expiry and test that contract. Add rate limits on invitation creation and username lookup. Do not trust online/presence display unless it is backed by a heartbeat with expiry.

## Target architecture (incremental, no unnecessary services)

Keep a **modular monolith**: Next.js route handlers and server-side domain functions, Supabase PostgreSQL as the source of truth, and Supabase Auth/Realtime as currently deployed. Do not introduce microservices until measured throughput or operational requirements make a process boundary necessary.

### Frontend

Keep App Router pages and shared visual components, but gradually group domain logic by feature (`games`, `matchmaking`, `friends`, `puzzles`, `tournaments`, `clubs`, `learning`). Separate presentational components from server/API access. Generate and commit Supabase `Database` types; no generated database client type was found in `src/types/`. Validate API responses and mutation input at boundaries. Use a shared error/loading/empty-state pattern and test keyboard, screen reader, narrow layouts, and retry behavior.

Retain Chess Arena's existing dark graphite/green identity rather than recreating another platform. Use a single token system for contrast, board, focus, and status colors; do not copy Lichess/Chess.com assets, board themes, illustrations, wording, or proprietary interfaces.

Localization must cover every visible route, not only navigation. Set `lang` and `dir` before first paint (server-readable preference/cookie or an SSR-safe bootstrap), use logical CSS properties, and test Arabic board controls, side panels, dialogs, numbers, and mixed-direction usernames. Add translated English/French/Arabic strings as a requirement for new screens.

### Backend service boundaries

These are logical modules in the existing application—not separate deployments.

| Module | Responsibility and contract | Persistence/security/failure behavior |
|---|---|---|
| Auth/profile | Supabase Auth identity, profile provisioning, public profile projection, private preferences | Keep profile creation idempotent with Auth lifecycle; expose only selected public fields; report missing profile as actionable repair, not silent fallback. |
| Friends/invitations | Search/requests/block state; create invitation from validated game options; accept to create and link a game | Authenticated RPCs, participant/relationship checks, duplicate/expiry semantics, atomic accept; rate-limit search and invite writes. |
| Matchmaking | Enqueue/cancel/status and atomic pair/game creation | Auth-derived user/rating only, transaction/row locks, uniqueness, expiry, active-game guard; return stable conflict/queued/matched states. |
| Game service | Load authorized snapshot, validate chess action, persist versioned action, complete once | Server-side `chess.js`; transaction and idempotency; errors distinguish stale state, illegal action, forbidden, and DB unavailable. |
| Clock/game lifecycle | Server timestamps, increment, timeout, resign, draw, abandon, rematch | Durable clock/action state; server decides timeout/result; recovery reloads snapshot. |
| Rating/history | Apply agreed fixed rule, W/L/D, format totals/history | Same transaction as completion; unique `(game, player)` history; zero floor; one source of truth. |
| Puzzle/learning | Serve validated puzzle content, solve/hint verification, lesson completion/progress | Hide solutions from direct public reads; verify persisted FEN and full legal line; authenticated progress with idempotent upsert. |
| Tournament/club | Event creation, membership/registration/invitations; later pairings/rounds | Capacity checks under row lock; role-aware RPCs; pairing/result transactions and audit history before claiming competitive tournaments. |
| Notifications/moderation | Durable user notifications, abuse reports, blocks and admin review | User-scoped reads, staff-only actions, audit trail, retention/rate limits. Currently missing. |
| Billing/admin | Subscription entitlements and operational management | Not implemented. Add only after business model, provider, privacy, refund, and entitlement rules are chosen. Never derive entitlement from client state. |

### Proposed data evolution (do not execute from this report)

Keep existing tables and add forward-only schema changes only after staging review:

- `games`: add `state_version`, clock fields, draw-offer fields, completion reason, and optional rated/format policy consistency. Require both players and valid lifecycle transitions for competitive games.
- `game_actions`: append-only action sequence with unique `(game_id, sequence)` and `(game_id, idempotency_key)`. This can replace the ambiguous dual-write to JSONB and `game_moves`; migrate historical data only after validating PGN/FEN consistency.
- `matchmaking_queue`: include rating snapshot, search-window start/current bounds, created/updated/expiry timestamps; enforce one active entry per player and atomically transition both matched rows.
- `rating_history`: retain unique `(game_id, profile_id)`; use fixed-delta events and reconcile profile/per-format aggregates safely.
- `tournament_rounds` and `tournament_pairings`: only when round generation and result workflows are ready.
- `lessons`, `lesson_progress`, `notifications`, `reports`, and subscription/entitlement structures are future feature-specific additions; they are not prerequisites for fixing core game/invitation reliability.

Any real migration must use backups, a staging restore, explicit compatibility/backfill checks, and a rollback/recovery plan. This report does not run or authorize a migration.

## Public product research and independent product direction

Official public sources reviewed:

- [Lichess feature overview](https://lichess.org/features) describes free standard/variant play, arena and Swiss events, analysis, studies, puzzles, lessons, opening tools, PGN, friends, challenges, messaging, themes, and broad localization.
- [Chess.com gameplay help](https://support.chess.com/en/collections/6767237-gameplay) documents starting games/time controls, friend/open challenges, matchmaking, tournaments, game records, and player settings.
- [Chess.com welcome guide](https://support.chess.com/en/articles/8615318-welcome-to-chess-com) describes dashboard entry points into play, bots, puzzles, guided learning, Game Review, friends, and community.
- [Chess.com puzzle guide](https://support.chess.com/en/articles/8608686-how-do-puzzles-work-on-chess-com) documents rated puzzles, hints, themes, puzzle rush/survival, battle, daily puzzles, progress and membership limits.
- [Chess.com membership page](https://www.chess.com/membership) describes paid tiers around unlimited puzzles/lessons/review, bots, coach features, stats and ad removal.

Product lessons (not a cloning specification):

| Area | Public product behavior observed | Chess Arena technical implication |
|---|---|---|
| Homepage/onboarding | Home surfaces shortcuts to play, puzzles, lessons, review and community; returning players can resume an activity. | Build a small authenticated dashboard from real game/progress/invitation queries, with empty/loading/error states and no fabricated activity. |
| Play | New game flows choose a mode/time control/opponent; bot, friend, open challenge and matchmaking flows are distinct. | Validate a shared game-setup contract once, then create the game/queue/invitation through authenticated server operations. |
| Realtime gameplay | Live chess includes move synchronization, clocks, result handling, game records and tournament entry points. Public UX does not reveal either vendor's internal implementation. | Keep authoritative game state persisted; validate moves server-side; make clocks/timeouts server-authoritative; reconnect from a versioned snapshot and use realtime as a notification channel. |
| Social | Friend lists, player search, challenges, messaging, clubs/forums and live community are exposed as connected flows. | Use explicit friend/invite/block states, TTL-based presence, participant-scoped reads, abuse controls and durable notifications. |
| Learning | Guided learning progresses from fundamentals to strategic topics; topic search and continuation are surfaced. | Store authored lesson/content versions and per-user progress; do not generate repeated quiz content at runtime or count templates as completed curriculum. |
| Puzzles | Rated and themed practice, hints, timed streak/rush modes, daily content and results/progress are surfaced. | Validate FEN and every legal solution line at content-ingest time; track attempts/progress/rating server-side and prevent direct solution leakage. |
| Analysis/review | Game Review shows accuracy, move classifications and improvement guidance; analysis boards support engine exploration and PGN. | Persist canonical PGN/actions, run engine jobs asynchronously for online games, version evaluations, and keep the browser worker for local analysis. |
| Competitive | Ratings, leaderboards, arena/Swiss/tournament formats, schedules, standings and past results are visible. | Complete transaction-safe ratings plus actual pairing/round/result lifecycle before marketing a tournament as competitive. |
| SaaS/billing | Chess.com public pages present tiered premium access; Lichess public page presents core features as free and Patron support. | Define Chess Arena's own paid value and server-enforced entitlements only after choosing a billing provider; keep fair competitive play independent of client-side payment state. |

1. A clear home dashboard routes users to their next action: play, continue a lesson, solve a puzzle, or review a recent game. Chess Arena should use its own ranking/retention loop and avoid fake activity data.
2. The game loop includes configurable time controls/colors, direct challenges, matchmaking, reconnect/recovery, result handling, rematch and a retrievable game record. Chess Arena should ship a coherent smaller set before adding variants.
3. Learning/puzzles require valid content, verification, progress/history, difficulty calibration and meaningful explanations—not just a large displayed lesson count.
4. Analysis and review depend on persisted legal PGN/moves and a trusted engine workflow. Current local bot analysis is a useful base, but it is not online post-game review for multiplayer records.
5. Social trust requires consent-based friend requests, block/report controls, reliable online presence, and controlled messaging. Add these before chat/community growth.
6. The public monetization approaches differ: Chess.com presents tiered premium access; Lichess explicitly presents the same core features to free and Patron accounts and frames Patron as support. Chess Arena can choose an original model—e.g. optional coaching/structured learning or cosmetic/customization perks—without gating core fair play, copying tier names, or promising billing until implemented.
7. Standout Chess Arena opportunity: a transparent fixed-rating system, clear verified progress, robust Arabic RTL support, and reliable friend matches. These fit its own identity and current codebase better than feature-count parity.

## Open-source repository and license compatibility matrix

These repositories exist and their README, license metadata, top-level layout, and relevant package/build metadata were inspected. Reuse concepts only; do not copy proprietary product assets, branding, text, or private APIs.

| Repository | Purpose, structure, dependency/build evidence | License and compatibility | Recommendation |
|---|---|---|---|
| [lichess-org/lila](https://github.com/lichess-org/lila) | Full Lichess server. Scala 3/Play-derived modular monolith; `app/`, `modules/`, `conf/`, `ui/`, `tests/`; README describes MongoDB game storage, Redis/WebSocket separation, Stockfish analysis workers, and a large domain-module graph. `build.sbt` lists Scala server dependencies; `package.json` covers frontend tooling including Chessground, chessops, snabbdom and TypeScript. | AGPL-3.0-or-later per README/LICENSE. Network copyleft obligations require legal review for a closed commercial SaaS; its dependencies and bundled assets also need review. | Excellent architecture study for domain boundaries, matchmaking, game lifecycle, analysis queues and tournament modules. Not a practical code transplant into this Next/Supabase app. |
| [lichess-org/chessground](https://github.com/lichess-org/chessground) | Chessboard interaction/rendering library, not a rules engine. `src/` separates board/render/state/config/events/drag/draw/premove/FEN; package has no runtime dependencies and tests with Vitest. README calls out mobile input, premoves, SVG arrows, FEN, fluid sizing, and configurable styles. | GPL-3.0-or-later. Its README says web use requires the combined work to be distributed under GPL and source released. This conflicts with a closed/proprietary interpretation of README's “Commercial use only.” | The concepts are useful; keep the existing `react-chessboard` (MIT) unless the product owner accepts GPL obligations or obtains another compatible license. Do not reuse its artwork/theme assets. |
| [lichess-org/stockfish.js](https://github.com/lichess-org/stockfish.js) | Stockfish-to-JS/WASM project. `Readme.md` calls it passively maintained, says browser-support bug fixes continue, and points active development to `stockfish-web`. `package.json` is v10.0.2, declares no npm dependencies, and packages JS/WASM entrypoints. Repository and `Copying.txt` are present; latest observed commit was 2026-02-08. | GitHub license metadata and `Copying.txt` identify GPL-3.0. | Not a better fit than the installed, pinned `stockfish` 19.0.1 package; keep the current worker boundary and audit distribution/source-notice obligations. |
| [lichess-org/stockfish-web](https://github.com/lichess-org/stockfish-web) | Current Lichess Stockfish build tooling. Python `build.py`, patches, and Emscripten builds; README says it supports multiple engine targets and is optimized for Lichess, not straightforward to load as a general package. `package.json` v0.6.1 lists TypeScript and `@types/node` as dev dependencies. Latest observed commit: 2026-12-02. | **License metadata conflicts:** checked-in `LICENSE` is GNU GPL version 3, while `package.json` declares `AGPL-3.0-or-later`. Do not choose one interpretation without upstream/legal clarification; both require review for the intended distribution. | Research its worker/build approaches only; avoid swapping it in until the license discrepancy is resolved and there is a clear engineering need. |
| [amiwrpremium/eye-on-chess](https://github.com/amiwrpremium/eye-on-chess) | Self-hosted chess platform. MIT monorepo with `apps/web`, `apps/api`, `apps/admin`, `packages/chess`, `packages/ui`; API package uses Fastify, Prisma/PostgreSQL, Redis, Socket.IO, Zod, metrics and a worker; web package uses Next 14, React 18, Zustand, Chessground. README also documents Docker/Nginx/observability. | Repository LICENSE is MIT, but its dependencies and bundled Stockfish/Chessground have separate licenses; MIT does not relicense those components. The project README acknowledges GPL Stockfish and Chessground. | Useful reference for domain package boundaries, server validation, worker separation and operations. Do not import the monorepo wholesale or assume all dependency licensing is MIT. |

Repository availability, current README/license pages, package metadata, and recent commit metadata were rechecked on 2026-12-12. Latest observed commits: `lila` 2026-12-12, `chessground` 2026-10-20, `stockfish.js` 2026-02-08, `stockfish-web` 2026-12-02, and `eye-on-chess` 2026-04-01. These timestamps are a snapshot, not a maintenance guarantee. Revalidation found a `stockfish-web` license discrepancy rather than a single corrected license: the repository's `LICENSE` is GPL-3.0, but its npm package metadata declares AGPL-3.0-or-later. Resolve that before reuse. The `eye-on-chess` root and package files confirm a monorepo; its web package currently declares Next 14/React 18/Chessground/Zustand and its API package declares Fastify 5/Prisma 6/Socket.IO. Inspect each package's transitive licenses before any reuse.

### Chess Arena's current direct-license observations

- `stockfish` 19.0.1 is GPL-3.0 and copied into `public/stockfish` as part of install/build; the README says its license/source notice is served. Keep those notices and seek legal review for the actual commercial distribution model.
- `chess.js` reports BSD-2-Clause; `react-chessboard` reports MIT.
- No top-level `LICENSE` file was found, while README says “Commercial use only.” That statement does not override third-party license conditions and should be reconciled with counsel.
- The complete transitive dependency/license inventory has not been generated. Before release, generate a lockfile-based SBOM, identify copyleft/prohibited licenses and bundled WASM/assets, and verify notices/source-offer obligations against the deployed distribution.

## Prioritized rollout

### P0 — Correctness and release safety

1. Confirm actual staging schema and migration state; do not run the concatenated runner on production until a staging restore has passed.
2. Resolve and align the fixed-rating contract across all SQL definitions, aggregate tables, profile defaults/backfill, game finalization, leaderboard and tests.
3. Repair/replace malformed puzzle seed content in a forward-only migration after checking whether those puzzle IDs exist in each environment.
4. Verify the invitation happy path and failure cases with two staging accounts; preserve the new explicit missing-profile response.
5. Keep `server/socket.js` disconnected and clearly marked non-production.
6. Resolve GPL/AGPL distribution obligations and create an SBOM before commercial release.

### P1 — Reliable online chess

1. Add active-game and rating-window criteria, widening, expiry, and cancellation/match race tests to matchmaking.
2. Add versioned/idempotent game actions, server-authoritative clocks, draw offers, reconnection, abandonment policy and rematch.
3. Choose a canonical move/history representation and validate PGN/FEN replay invariants.
4. Add durable presence/notifications and basic block/report/moderation flows before scaling social features.

### P2 — Truthful product surfaces

1. Either implement live broadcasts and real lesson booking or label/remove the mock surfaces.
2. Replace generated lesson templates with authored, validated content and persisted completion/progress.
3. Build tournament pairing/round/result flows only after registration and game lifecycle are proven.
4. Complete translation/RTL/accessibility and responsive QA route by route.
5. Decide the business model and billing provider before subscription schema or premium gating.

## Revalidation addendum (2026-12-12)

This addendum records source facts verified after the original audit. It does not imply that production Supabase state was queried.

### Critical corrections and additional risks

**Puzzle-catalog follow-up (2026-12-12):** the legacy seed findings below remain true of `schema.sql`, but a separate 100-record catalog and forward migration have since been generated and locally validated. The migration is in the canonical runner but has not been applied; staging verification is still required. The initial local version still exposed unauthenticated hints; the later security follow-up fixed that path and the public-client explanation query. The full local Jest suite now has 64 tests; invitation coverage remains mocked and is not end-to-end.

**Staging verification gate (2026-12-12):** no staging project can be identified from this workspace: no Supabase config, linked project reference, or CLI is present. `.env.local` was not read, and no database URL or Supabase URL/service-role variable was present in the process environment. After the owner signed in, the dashboard showed one visible organization with one project: generic name, reference `scvlesqzxkpijukxzfof`, region `eu-north-1`, Nano compute. That project is **not confirmed as staging or production**; no separate staging project was visible in that organization. The new-project form was prepared for `chessarena-staging` in North EU with automatic RLS enabled and automatic API grants disabled; submission was blocked because the dashboard still showed “Password is required.” No project was created, no individual project detail/database page was opened, and no SQL was executed. Before execution, confirm/create a separate non-production project and recoverable staging backup; run only the two reviewed puzzle SQL files after read-only preflight, not the seven-file migration runner.

**Legacy puzzle progress:** repository-wide source search found no runtime `puzzle_progress` query or write; only the legacy SQL table/policies and the exported `PuzzleProgress` TypeScript interface remain. The new flow uses `puzzle_attempts` and does not drop, rewrite, or backfill legacy progress. This is a local-source finding; external clients or deployed code may still depend on the old table. Preserve it until staging confirms consumers and retention requirements.

**SQL compatibility notes:** the catalog seed creates a unique `(source, source_id)` index, deactivates all existing puzzle rows, then upserts the catalog. It preserves rows but can make non-catalog puzzles inactive; preflight duplicate source identities and current active-row consumers. The security migration creates tables with `IF NOT EXISTS`, which does not repair an existing incompatible definition. It enables RLS without user policies and relies on service-role access. Validate effective table/column grants, role memberships and function ACLs in the confirmed staging database rather than inferring safety from `REVOKE` statements.

1. **Puzzle content:** validating every seed with the repository's `chess.js` package found seven invalid FENs out of ten. Four use `A` as a piece; three have overfull ranks. IDs `...0001` and `...0002` are legal mate-in-one lines; `...0009` parses and accepts `Bc5`, but no engine or authored-source evidence establishes that move as a correct tactic. The compatibility seed only inserts IDs 1 and 2 and does not repair conflicting rows.
2. **Ratings:** `schema.sql` and the final function installed by the migration runner both use K-factor Elo; the intervening `player_intelligence.sql` function uses fixed deltas and has a `rated = false` guard. The final function has no such guard and does not maintain per-format ratings/history. `src/lib/rating.ts` exports the requested fixed-delta helper, but it has no call sites. Null/backfilled rating values fall back to 1200 in several paths, and matchmaking game snapshots are hard-coded to 200 rather than using actual player ratings.
3. **Migration privilege order:** `player_intelligence.sql` grants authenticated callers access to a `SECURITY DEFINER` game-action RPC whose actor id is a parameter and is not checked against `auth.uid()`. The later migration revokes that grant and grants `service_role` only. The canonical runner wraps the complete ordered chain in one transaction, so the intermediate grant is not committed when that runner succeeds; the risk applies to partial/manual application or a deployed database whose final grants differ. Verify effective `EXECUTE` rights on staging and never infer them from the checked-in final file.
4. **RLS inventory gap:** `player_intelligence.sql` creates `player_ratings`, `rating_history`, `achievements`, `player_achievements`, and `opening_statistics` without explicit RLS enablement or role grants/policies. This is a source-level omission; actual exposure is **unknown** until `relrowsecurity`, table grants, default privileges, and policies are inspected in the target database. By contrast, the core profile grants explicitly omit `profiles.preferences`, and `user_preferences` is owner-scoped; the earlier schema does not establish a public preferences leak.
5. **Game creation race:** direct invitation acceptance serializes only against callers taking its `chessarena-matchmaking` advisory lock. The matchmaking RPC does not take that lock and has no active-game guard; the separate shareable-challenge accept RPC locks only its own challenge row and has no active-game guard. A player may therefore be created into another active game through concurrent or sequential paths. `FOR UPDATE SKIP LOCKED` on a queue candidate is not a cross-path player lock or an active-game invariant.
6. **Puzzle solution disclosure (current local status):** the prior `/step` contract exposed expected moves and the page queried `explanation` publicly. The current source requires authentication, removes move strings from API responses, caps progressive hints and hourly attempts, and only returns explanation after a solved attempt. A new `puzzle_security_and_progress.sql` migration restricts public columns and creates private history/rating tables, but it is unapplied and untested on staging. The checked-in CC0 catalog and public source URLs make solution secrecy impossible for repository/source readers; keep puzzle rating positioned as progression scoring.
7. **Legacy Socket.IO boundary:** `server/socket.js` is not connected to the active HTTP game flow and is process-memory based. If separately exposed, `GameState.makeMove` does not reject a user who is neither player, and resign/draw handlers do not verify game participation; it also maintains a separate clock/state and is not a safe fallback for production multiplayer. Keep it disabled until independently secured and redesigned.
8. **Invitation verification:** the source path is wired from invitation acceptance through returned `gameId`, `/game/[gameId]`, participant authorization, database reload, Realtime notification and three-second polling fallback. Passing Jest tests are not proof of database/RLS or two-account real-time behavior; the invitation API tests mock Supabase. End-to-end lifecycle remains unverified.

### Additional architecture coverage

- Puzzle API handlers now include authenticated attempt creation, move/hint actions, post-solve explanation, and per-user history; the legacy direct solve handler returns 410. The puzzle API uses input shape validation, an attempt rate cap, a three-hint cap, and service-role-only RPCs in the new migration. The rest of the application still has no shared API schema-validation/rate-limiting layer; username search and other write APIs need separate abuse controls.
- No custom App Router `error.tsx`, `loading.tsx`, or `not-found.tsx` files were found. Existing pages implement local states inconsistently. Auth and localization are React contexts; page state is otherwise local. Arabic direction is applied client-side while the document starts with `lang="en"`, so first-paint and complete RTL behavior remain incomplete.
- The game API validates legal moves server-side and the SQL function locks the game row and checks expected FEN. Realtime events trigger a reload; polling recovers missed events. This is reasonable at current scale, but clocks, draw offers, durable action sequence/idempotency, timeout adjudication, abandoned-game cleanup, and rematch are absent from this web path.
- `game_moves` and `games.moves` remain competing history stores; the current completion RPC writes the JSONB game state, not `game_moves`. No canonical move-store invariant was verified.
- `send_direct_message` is protected by accepted-friend and block checks, but UI delivery is polling rather than Realtime. `online_status` exists in SQL but no heartbeat/expiry lifecycle was found. No subscriptions, billing, entitlements, general notifications, abuse reports, or complete moderation workflows were found. The admin page is a role-gated placeholder; coaching/session pages use static/local state.
- The runner applies SQL files in fixed order and tracks migration checksums. `verified_puzzles_seed.sql` is followed by `puzzle_security_and_progress.sql`. `fix_game_invitations.sql` is excluded from the runner and mirrors the canonical invitation migration; use the runner instead of applying both manually.

### Lint warning assessment

`npm run lint` returns 0 errors and 37 `@typescript-eslint/no-unused-vars` warnings. They are unused imports in classroom, learning, live, home, sessions, and `ChessBoard`, plus unused lesson translation binding `t`, unused booking `step`/`setStep` state, and unused `PlayAFriendModal` loading state. They are not build blockers and are unlikely to cause runtime faults by themselves, but the unused booking state and invitation loading state are signals of incomplete UI flows. Remove or wire them as part of the relevant implementation; do not suppress the rule wholesale.

## Verification performed for this audit

- Focused puzzle security tests: **8 tests passed** with mocked Supabase. They cover authentication, malformed solution-bearing fields, progressive hint caps/no move leakage, attempt creation, correct/incorrect move RPC calls, and post-solve explanation gating. They do not execute SQL or prove a real-user database journey.
- Full local Jest suite: **64 tests passed in 10 suites**. Invitation and puzzle API tests use mocks; no test proves a live database or two-account flow.
- The initial production build attempt exposed a helper-scope TypeScript error in the puzzle route. The helper was moved to module scope; the final production build and standalone TypeScript check passed.
- Targeted ESLint on the changed puzzle page and API handlers passed after the helper-scope fix. The earlier full lint had 37 unused-variable warnings; full lint was not rerun in this follow-up.
- `npm run puzzles:curate`: processed 6,217,718 source rows and generated 100 records (25 Easy, 25 Medium, 25 Hard, 25 Expert). FEN/line legality, SAN/UCI consistency, attribution, uniqueness, mate-tagged outcomes, and Stockfish 19.0.1 depth-16 first moves were checked.
- `npm run puzzles:validate`: independently revalidated the checked-in JSON: **100 valid, 0 invalid, 0 duplicates, 0 missing attributions, 100 Stockfish-confirmed first moves**.
- The puzzle SQL migrations and application source changes are local only. No Supabase query, migration execution, production data change, credential inspection, auth change, or deployment was performed. A read-only catalog review found 100/100 stored first-move metadata matches and an opponent reply in every recorded line; all 100 generated notes still require human review. See `docs/architecture/puzzle-validation-report.md` for the staging runbook and public-source limitation.

