# Staging database migrations

These commands target only the Staging Supabase project `hyrywxocvjnbdzwojfds`.
The pinned project URL, pooler host, port, database, database user, minimum
PostgreSQL version, and known Production deny reference live in
[`staging.lock.js`](./staging.lock.js). Do not edit the lock to accommodate an
unverified endpoint.

## Configure the local process

Use an approved secret manager or process environment to provide the values
shown in [`staging.env.example`](../../staging.env.example). The scripts do not
load `.env.local` or the example file.

Manually verify the pooler host in the Staging Supabase Dashboard and keep
`STAGING_POOLER_HOST` equal to the pinned value. Point `PGSSLROOTCERT` to the
reviewed Staging CA PEM and set `STAGING_CA_SHA256` to the SHA-256 digest of
that exact PEM. The digest is not a substitute for independently reviewing the
certificate. Add any additional confirmed Production project references to
`PRODUCTION_DENY_REFS` in the lock before using this workflow.

To get the CA digest without printing certificate contents, use either:

```powershell
npm run db:hash-staging-ca
npm run db:hash-staging-ca -- "C:\absolute\path\to\reviewed-staging-ca.pem"
```

The first form reads `PGSSLROOTCERT`; the second uses the supplied path. Copy
the single SHA-256 line into `STAGING_CA_SHA256` in the secure process
environment.

The static preflight requires all of the following:

- `DATABASE_URL`, with the exact Staging project-scoped user, pinned pooler,
  database `postgres`, port `5432`, and `sslmode=verify-full`
- `SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_URL`, both exactly the pinned
  Staging Supabase URL
- `STAGING_POOLER_HOST`, equal to the pinned pooler
- `PGSSLROOTCERT` (or `SSL_ROOT_CERT`) and a matching 64-character
  `STAGING_CA_SHA256`

It rejects the known Production reference, unrecognized routes, placeholder
credentials, localhost, and legacy generic database URL variables. It never
prints URL credentials. Its output is a `[PASS]` / `[FAIL]` checklist for URLs,
host, user, database/port, TLS mode, CA path, CA hash, and Production deny
checks. `ALLOW_STAGING_MIGRATE` is informational only during this static
preflight and is not required.

## Commands

First populate the process environment securely, then run static validation.
This does not connect to a database:

```powershell
npm run db:preflight:staging
```

After static preflight passes and before any apply, the live identity and schema
gates can be checked without migration SQL:

```powershell
npm run db:check:staging
```

This command requires the same Staging connection environment but does not
require `ALLOW_STAGING_MIGRATE`. It opens a `BEGIN READ ONLY` transaction and
checks the database identity, marker, PostgreSQL version, schema baseline, and
ledger. It performs no DDL or writes.

Only after reviewing a successful preflight, explicitly enable apply for the
process and run the guarded migration command:

```powershell
$env:ALLOW_STAGING_MIGRATE = "1"
try {
  npm run db:migrate:staging
}
finally {
  $env:ALLOW_STAGING_MIGRATE = "0"
}
```

`npm run db:migrate` is an alias for the same guarded Staging apply path. It
still requires the exact static preflight and `ALLOW_STAGING_MIGRATE=1`.
Running `node scripts/migrate-staging.js` without a mode performs static
preflight only. The legacy `scripts/migrate.js` wrapper uses that same mode
handler. The former standalone puzzle-view migration is disabled; it cannot
connect or apply SQL.

## One-time Staging identity marker

The migration runner refuses to apply SQL unless the read-only identity check
finds exactly one marker row, owned by `postgres`, with no write privileges
for `PUBLIC`, `anon`, `authenticated`, or `service_role`. Only after verifying
the project reference in the Staging Dashboard, provision this marker once
using the Staging SQL editor while signed in as the database administrator:

```sql
CREATE TABLE public.chessarena_environment_identity (
  environment TEXT PRIMARY KEY CHECK (environment = 'staging'),
  project_ref TEXT NOT NULL UNIQUE
    CHECK (project_ref = 'hyrywxocvjnbdzwojfds')
);

ALTER TABLE public.chessarena_environment_identity OWNER TO postgres;
ALTER TABLE public.chessarena_environment_identity ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.chessarena_environment_identity
  FROM PUBLIC, anon, authenticated, service_role;

INSERT INTO public.chessarena_environment_identity (environment, project_ref)
VALUES ('staging', 'hyrywxocvjnbdzwojfds');
```

Do not rerun this provisioning SQL if the relation already exists. Inspect it
read-only and resolve any mismatch before continuing. Then run
`npm run db:check:staging`; that command only checks the marker and schema and
does not apply migrations.

## Database-side gates

After static checks and the explicit apply opt-in, the runner connects using
only the validated host/user/database and verified CA. Before any migration
SQL it checks the database role/name, PostgreSQL 15+, Supabase schemas and
roles, an independently provisioned read-only Staging identity marker, and
the application schema baseline. An empty/untracked or inconsistent schema
is refused. The existing eight-file migration order is applied in one
transaction and recorded in a protected, checksum- and order-validated
migration ledger.

No live Staging or Production verification has been performed as part of this
implementation. Do not treat successful local static preflight or these
guards as proof that the actual Staging database is ready. Independently
verify the target, marker, baseline, backups, and restore procedure before
authorizing apply. Production remains a separate checklist and is never a
valid target for these scripts.
