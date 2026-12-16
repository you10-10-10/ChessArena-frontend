# ChessArena

A chess platform project with local play, Supabase-backed account flows, and database-backed player features.

## Features

- **Local chess**: Play against a local computer opponent or a two-player hot-seat game without an account. The board supports legal-move hints, click or drag moves, move history, undo, castling, en passant, and a choice of promotion piece. Computer opponents use Stockfish 19 in a browser worker.
- **Game Review**: Participants can analyze completed online games with move classifications, alternative lines, an evaluation graph and winning-chance bar, and a PGN export. Review reports can generate local practice positions from analyzed inaccuracies, mistakes, and blunders; this practice does not affect ratings or persist mastery progress.
- **Analysis board**: The `/analysis` page imports one or more PGN games or a FEN position, analyzes them locally with the existing Stockfish worker, and supports replay, move-by-move evaluation, alternative lines, and PGN export. Imported analysis stays in the browser and is not saved to an account.
- **Accounts**: Supabase email/password sign-up, sign-in, and password reset, plus Google and GitHub OAuth sign-in on both account forms. OAuth is not active until each provider is configured in Supabase Auth; the client IDs and secrets stay in provider dashboards and are never exposed to the browser.
- **Player features**: Database-backed profiles, game history, private settings, public chess clubs with owner-managed membership, and a leaderboard updated transactionally when online games finish
- **Matchmaking**: Authenticated database queue and server-validated game moves; completed online games update player records and Elo ratings exactly once (requires the latest migration)
- **Friend challenges**: Challenge a registered player by username or create a one-hour share link; links can be locked to a chosen account or left open to the first signed-in player who accepts
- **Tournaments and puzzles**: Create public tournaments with arena, Swiss, knockout, or round-robin formats; configure clocks, capacity, schedule, and optional club affiliation; invite registered players by username. Pairings, rounds, live game assignment, and results are not implemented yet. The legacy `schema.sql` puzzle seed still contains seven invalid FEN rows; separate forward migrations provide a locally verified 100-puzzle Lichess CC0 catalog and authenticated, server-validated puzzle attempts, progressive non-move hints, per-user puzzle rating, and history. These migrations have not been applied to any database. Puzzle rating is progression scoring, not cheat-resistant competition: the catalog and its source solution lines are public CC0 data checked into this repository.
- **Social**: Search profiles, send/accept database-backed friend requests, and privately message accepted friends with emoji support and read receipts

## Technology Stack

- **Frontend**: Next.js, React, TypeScript, Tailwind CSS
- **Backend**: Supabase (PostgreSQL + Auth)
- **Chess Engine**: chess.js
- **Multiplayer**: Database matchmaking and HTTP move synchronization; the standalone Socket.IO service is not currently connected to the web game flow
- **Hosting**: Vercel for frontend, Supabase for backend

## Quick Start

Requires Node.js 20.9 or newer.

```bash
# Install dependencies
npm install

# Run development server
npm run dev

# Build for production
npm run build

# Start production server
npm start
```

## Google and GitHub OAuth setup

The app sends OAuth users back to `https://<your-app-domain>/auth/callback` (or `http://localhost:3000/auth/callback` locally). There are two separate callback settings: Google/GitHub send the user to Supabase, then Supabase redirects to the app callback.

### 1. Configure Supabase Auth URLs

In the Supabase Dashboard for the project you intend to use:

1. Open **Authentication → URL Configuration**.
2. Set **Site URL** to the app's base origin, for example `https://chess.example.com` (no callback path).
3. Add these exact app URLs to **Redirect URLs**:
   - `http://localhost:3000/auth/callback`
   - `http://127.0.0.1:3000/auth/callback` if you use that local host
   - `https://<your-app-domain>/auth/callback`
   - Add each preview origin explicitly if you use preview deployments.
4. Open **Authentication → Providers** and enable Google and GitHub after creating their OAuth apps below.
5. Copy each provider's **Client ID** and **Client Secret** into its corresponding Supabase provider form, then save.

The provider-console callback URL for both providers is the Supabase URL shown on the provider form:

`https://<project-ref>.supabase.co/auth/v1/callback`

Use the value shown by your Supabase Dashboard if your project uses a custom Auth domain.

### 2. Configure Google

1. In [Google Cloud Console](https://console.cloud.google.com/auth/clients), create an OAuth client ID with application type **Web application**.
2. Under **Authorized JavaScript origins**, add the app origins:
   - `http://localhost:3000` for local development
   - `http://127.0.0.1:3000` if you use that local host
   - `https://<your-app-domain>` for the deployed app
3. Under **Authorized redirect URIs**, add the Supabase callback URL above. Do not enter the app's `/auth/callback` URL here.
4. Configure the OAuth consent screen/branding and provide the `openid`, `email`, and `profile` scopes. If the consent screen is in testing mode, add the accounts that will test it.
5. Copy the Google **Client ID** and **Client Secret** into **Supabase Dashboard → Authentication → Providers → Google**.

### 3. Configure GitHub

1. In GitHub, open **Settings → Developer settings → OAuth Apps → New OAuth App**.
2. Set **Application name** to ChessArena, **Homepage URL** to the app origin, and **Authorization callback URL** to the Supabase callback URL above.
3. Create the app, copy its **Client ID**, and generate a **Client Secret**.
4. Enter those values in **Supabase Dashboard → Authentication → Providers → GitHub** and enable the provider.
5. GitHub OAuth Apps have one callback URL. For separate local and deployed Supabase projects, create a separate GitHub OAuth App for each project/environment.

### 4. Keep credentials private and verify

- The browser uses only `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` (the Supabase publishable/anon key). Provider secrets belong only in the Supabase Dashboard. Never put Google/GitHub client secrets or a Supabase service-role key in a `NEXT_PUBLIC_*` variable or frontend source.
- No provider credentials are included in this repository. The buttons call Supabase Auth, but a provider is not considered connected until its dashboard configuration is saved and a real login completes successfully.
- After configuration, test one Google login and one GitHub login on the exact local/deployed origins added to Supabase's redirect allow-list.

## Database

The database migration runner is intentionally pinned to ChessArena staging (`hyrywxocvjnbdzwojfds`). It does not load `.env.local` and does not accept `DATABASE_URL`, `POSTGRES_URL`, or `SUPABASE_DB_URL`. Before running it, provide these process environment variables:

- `CHESSARENA_STAGING_PROJECT_REF=hyrywxocvjnbdzwojfds`
- `STAGING_DATABASE_HOST=aws-1-eu-north-1.pooler.supabase.com` (the runner rejects any other hostname)
- `STAGING_DATABASE_PASSWORD`: the staging database password, supplied from an approved secret store and never printed or committed
- `STAGING_DATABASE_SSL_CA`: path to the downloaded Supabase database CA certificate

The runner fixes the database name, port, and project-scoped username in code, verifies the TLS certificate, and rejects other project references and generic connection URLs. It applies the following files in one transaction: `sql/schema.sql`, `sql/fix_matchmaking_and_seed_puzzles.sql`, `sql/player_intelligence.sql`, `sql/verified_puzzles_seed.sql`, `sql/puzzle_security_and_progress.sql`, `sql/game_invitations.sql`, and `sql/shareable_game_challenges.sql`. It must not be run until the complete sequence, target, and recovery plan have separate approval.

```bash
npm run db:migrate
```

`apply_online_game_action` is defined once in `sql/player_intelligence.sql` and is executable only by `service_role`; the game route obtains the actor from the verified session rather than request data. Rated online games apply fixed +8/-8 deltas (draws are 0, with a floor of 0) to both profile and format ratings, and write history in the same transaction. The verified puzzle seed manages only rows marked `verified_lichess_100_v1`, preserves existing puzzle UUIDs, and leaves unmarked legacy/unrelated rows untouched. It deactivates stale rows only within that marked catalog and upserts exactly 100 active, verified catalog records. The following puzzle-security migration preserves the separate initial puzzle rating of 100 and its +8/-8 completion behavior. None of these migrations have been applied to a database as part of this local code change.

For an existing Supabase project where the `games` table predates these columns, existing accounts are missing profiles, or you want the matchmaking/game-result compatibility updates, apply `sql/fix_matchmaking_and_seed_puzzles.sql` before the invitation and challenge migrations. `npm run db:migrate` includes that ordering. Private messages are limited to accepted, non-blocked friendships. Shareable challenge links expire after one hour and require both players to sign in.

### Global notifications

The global notification center builds its persistent activity history from the existing `friendships`, `game_invitations`, `games`, and unread `direct_messages` records, subject to their existing row-level security policies. Read markers and sound preferences are stored in the signed-in user's browser; notification history is not copied into a second database table. Toasts are session-only. The center subscribes to Supabase Realtime for those source tables.

`sql/game_invitations.sql` already adds invitations and games to the Realtime publication. `sql/global_notifications_realtime.sql` is a separate, unapplied migration that adds friendships and direct messages and defines the authenticated-only `decline_friend_request` RPC. It has not been run. Apply it only through the approved database change process before expecting friend-decline actions and those Realtime events to work. Friend online/offline presence is not currently supported by the platform and is not included in this notification center.

The puzzle catalog scripts can be run locally without database access:

```bash
npm run puzzles:curate
npm run puzzles:validate
```

The first command streams the public Lichess CC0 puzzle database and generates the JSON catalog, SQL seed, and validation report; the second replays the checked-in lines and reruns Stockfish checks. Neither command applies SQL. Do not rerun curation for the existing verified catalog unless intentionally refreshing it. The source does not include authored coaching explanations; all 100 stored notes remain subject to human review. See `docs/architecture/puzzle-validation-report.md` for the explanation-quality caveat and staging-only verification procedure.

## Development

- Authentication: Configure Supabase Auth email delivery, redirect URLs, and rate limits.
- Database: Review and run the migration on a non-production project before applying it to production.
- Environment: Copy `.env.example` to `.env.local` and configure it privately.
- Checklist: See [PRODUCTION_READINESS.md](./PRODUCTION_READINESS.md) for audited status and remaining release gates.

### Stockfish engine

The full single-threaded Stockfish 19 WASM engine is copied from the pinned `stockfish` package into `public/stockfish` during install and before production builds. Its approximately 94 MB download is loaded only when a player starts a bot game and is cached by versioned asset URL. The engine is GPL-3.0; its license and source notice are served alongside the engine. Review GPL-3.0 obligations before distributing the application, especially for commercial use.

## Deployment

This application is **not yet certified production-ready**. See the production-readiness checklist for unverified flows and external blockers.

`.env.example` is a template, not a deployable environment file. Add its variables in your hosting provider's environment settings:

- Set `NEXT_PUBLIC_SUPABASE_URL` to your Supabase project URL and `NEXT_PUBLIC_SUPABASE_ANON_KEY` to its publishable (or legacy anon) key.
- Set `SUPABASE_URL` and `SUPABASE_SERVICE_KEY` for server-side services. Keep the service-role key private; do not use a `NEXT_PUBLIC_` prefix.
- The Socket.IO process is an isolated in-memory service and is not integrated into the web game flow; do not advertise it as production multiplayer.
- Let the hosting provider supply `PORT` in production.

## Screenshots

![Homepage](public/screenshots/homepage.png)
![Game Board](public/screenshots/gameboard.png)

## Roadmap

1.0.0 - Initial release with core features
1.1.0 - Mobile improvements and offline support
1.2.0 - Advanced analytics and coaching features
1.3.0 - Tournament system and ladders

## License

Commercial use only. Do not redistribute proprietary code from other chess platforms.