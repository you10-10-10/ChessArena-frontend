# Local ChessArena Nakama

This isolated development stack runs Nakama with its own local PostgreSQL
database. Nakama's runtime validates Supabase access tokens against the
configured Supabase Auth `/auth/v1/user` endpoint; it does not connect to the
Supabase database or Vercel. The first Nakama startup runs Nakama's built-in
schema migration against the local PostgreSQL database only.

All credentials in these files are local-only development values. Do not reuse
them outside this local stack.

## Supabase identity validation

Before using Nakama authentication:

1. In `nakama.yml`, set `runtime.env`'s `SUPABASE_AUTH_URL` to the Supabase
   project's HTTPS Auth user endpoint (`https://<project-host>/auth/v1/user`).
2. Set `SUPABASE_ANON_KEY` to that project's public anon/publishable key. Never
   use a service-role key here.
3. In the application's ignored `.env.local`, set
   `NEXT_PUBLIC_NAKAMA_URL=http://127.0.0.1:7350` and
   `NEXT_PUBLIC_NAKAMA_SERVER_KEY` to the `socket.server_key` configured in
   this local Nakama config. The Nakama server key is a public client key; do
   not put a Supabase service-role key in the browser.

The Nakama `BeforeAuthenticateCustom` hook sends the Supabase bearer token only
to the configured HTTPS Auth endpoint. It rejects invalid, expired,
unconfirmed, malformed, or unconfigured sessions, then replaces the supplied
custom ID with the verified Supabase UUID and discards client-supplied username
and custom variables. Supabase Auth performs JWT signature, issuer, audience,
expiry, and signing-key validation. Nakama sessions remain in memory and are
re-authenticated using the current Supabase access token rather than restored
from browser storage.

Start from the repository root:

```powershell
docker-compose -f .\nakama-local\compose.yaml up -d
```

Local endpoints:

- Nakama API and WebSocket: `http://127.0.0.1:7350`
- Nakama console: `http://127.0.0.1:7351`

The database has no host-published port; only the Nakama container can reach it
on the Compose network. The Nakama API and console bind to loopback only.

Stop the containers without deleting the local database volume:

```powershell
docker-compose -f .\nakama-local\compose.yaml down
```

## Sign-in and write restrictions

Supabase custom authentication is the only sign-in. The runtime refuses every
other provider, account linking and unlinking, session refresh, and client
storage, leaderboard and tournament writes. A client signs in again with its
current Supabase access token when the Nakama session expires.

Run the regression tests with `npx jest __tests__/nakama` and, with Docker,
`./nakama-local/tests/security.e2e.sh`.

## Match lifetime

A match ends after 60 seconds with no connected players, including one nobody joins.
It never ends while a player is connected. After the first move, both seats, colours
and the board wait for the same players to reconnect.
