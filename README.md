# ChessArena

A chess platform project with local play, Supabase-backed account flows, and database-backed player features.

## Features

- **Local chess**: Play against a local computer opponent or a two-player hot-seat game without an account. The board supports legal-move hints, click or drag moves, move history, undo, castling, en passant, and a choice of promotion piece. Computer opponents use Stockfish 19 in a browser worker.
- **Accounts**: Supabase email/password sign-up, sign-in, and password reset
- **Player features**: Database-backed profiles, game history, private settings, public chess clubs with owner-managed membership, and a leaderboard updated transactionally when online games finish
- **Matchmaking**: Authenticated database queue and server-validated game moves; completed online games update player records and Elo ratings exactly once (requires the latest migration)
- **Friend challenges**: Challenge a registered player by username or create a one-hour share link; links can be locked to a chosen account or left open to the first signed-in player who accepts
- **Tournaments and puzzles**: Create public tournaments with arena, Swiss, knockout, or round-robin formats; configure clocks, capacity, schedule, and optional club affiliation; invite registered players by username. Pairings, rounds, live game assignment, and results are not implemented yet. Curated mate-in-one puzzles are included.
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

## Database

Use Supabase for persistent data storage. Copy `.env.example` to `.env.local`, then set the Supabase project URL, public key, service-role key, and Postgres `DATABASE_URL`. For an IPv4-only network, use the project's **Session pooler** connection string from the Supabase Dashboard's **Connect** dialog, copying its host and `postgres.<PROJECT_REF>` username exactly. Use the downloaded database root certificate with `sslmode=verify-full` and `sslrootcert` as shown in the database repository's `.env.example`. The migration runner loads `.env.local` from its current working directory; an existing Windows process environment variable takes precedence. Run the migration from this project directory:

```bash
npm run db:migrate
```

Never expose `SUPABASE_SERVICE_KEY` or `DATABASE_URL` to the browser or commit them. The migration runner applies the schema, player-intelligence, matchmaking/game-result compatibility, friend-invitation, and shareable-challenge SQL in order, within a transaction. This includes invitation/game Realtime publication setup, row-level security policies, and two curated beginner mate-in-one puzzles. It also separates private preferences and hides puzzle solutions from public database roles. Review the SQL and test it on a non-production project first; establish a recoverable backup before applying schema changes to production. Do not run it with a publishable/anon key.

For an existing Supabase project where the `games` table predates these columns, existing accounts are missing profiles, or you want the matchmaking/game-result compatibility updates, apply `sql/fix_matchmaking_and_seed_puzzles.sql` before the invitation and challenge migrations. `npm run db:migrate` includes that ordering. Private messages are limited to accepted, non-blocked friendships and refresh automatically; real-time delivery is not configured. Shareable challenge links expire after one hour and require both players to sign in.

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