# Staging read-only auditor

This workflow is separate from the migration runners. It uses only the
`chessarena_preflight_ro` account and never loads `.env.local`, migration
credentials, SQL files, or caller-supplied SQL.

## Required local configuration

The connector reads:

- `%LOCALAPPDATA%\ChessArena\auditor\staging-auditor.config.json`
- `%LOCALAPPDATA%\ChessArena\certs\supabase-root.crt`
- `%LOCALAPPDATA%\ChessArena\auditor\secrets\staging-auditor.credential.xml`

The JSON config must contain only `poolerHost` and `caSha256`. Restrict its
file and directory ACLs to the current Windows user. Copy the
session-pooler host from the **Staging project's Dashboard → Connect** panel;
do not derive it from a region or reuse a host from another project. The
connector requires the verified host `aws-1-eu-north-1.pooler.supabase.com`
and pins the project reference, role, database, and session-pooler port in
code. The required pooler user is
`chessarena_preflight_ro.hyrywxocvjnbdzwojfds`.

Supabase documents the shared-pooler custom-role format as
`[ROLE].[PROJECT-REF]`. Use the session-pooler connection details, not a direct
or transaction-pooler endpoint.

## CA source and fingerprint pin

Supabase's official connection and SSL documentation directs users to download
the database root CA from the project's Dashboard under **Database Settings →
SSL Configuration**. The official docs state that `verify-full` validates
both the CA and hostname; the trusted-partner guide says the same CA works for
projects and the shared pooler.

The reviewed official documentation does not publish a SHA-256 checksum for
the CA. Do not copy a fingerprint from another project, infer one, or accept a
runtime-generated value without review. For initial setup:

1. Confirm the authenticated dashboard is open to Staging project
   `hyrywxocvjnbdzwojfds`.
2. Download its CA directly from the Dashboard SSL Configuration section and
   place the unmodified file at the fixed path above.
3. Validate that the file is a single, currently valid CA certificate. Compute
   a SHA-256 digest of the exact file bytes with Windows `Get-FileHash
   -Algorithm SHA256`; have a second operator review the source project,
   certificate, and digest. If an independently published Supabase digest
   becomes available, compare against it.
4. Put the reviewed digest (64 hex characters) in `caSha256`. The connector
   refuses a missing or mismatched pin, unexpected PEM content, invalid CA,
   or hostname verification failure. Never update the pin automatically.

The pooler endpoint is shared infrastructure, so the hostname alone does not
identify a project. The Staging project-scoped username is also mandatory and
must be checked against `current_user` after connection. Do not set or accept
host/user overrides through command-line arguments, generic database URLs, or
environment fallbacks.

## Credential lifecycle and execution

After an authorized Staging administrator provisions the auditor role and
sets its password, run `scripts/store-staging-secret.ps1 -Name auditor`
interactively. Enter the exact project-scoped username above. The password is
stored as a DPAPI-protected `PSCredential` for the current Windows user; the
auditor file ACL is restricted to that user, and the auditor entry refuses
overwrite. Do not use `-Replace`.

Run `scripts/run-staging-auditor.ps1`. The wrapper transfers the password to
the Node child process over its redirected standard-input pipe as one bounded
JSON payload—not an argument or environment variable. It does not launch a
shell, create a password file, or fall back to another credential. The child
process receives a cleared environment containing only the profile path and
required Windows system variables, so migration and service-role credentials
are not inherited. PowerShell and Node necessarily hold plaintext in memory
briefly; the wrapper clears references and the connector clears input buffers
best-effort.

The connector runs a fixed list of catalog `SELECT` queries inside
`BEGIN READ ONLY`. It does not accept SQL or query fragments from input, load
migrations, expose a query REPL, or call application RPCs. Before reporting,
it aborts if the account has effective application-table/column `SELECT` or
application-function `EXECUTE` privileges. Connection, TLS, identity, version,
query, and rollback errors stop with a non-zero exit; no migration credential
or alternate target is tried.

## Cleanup

After the audit, remove only the auditor-specific credential and local config
files if no longer required. To revoke the role, use the separately reviewed
Staging-only role rollback; do not invoke a migration runner. Keep the existing
`database` and `service-role` credential files untouched.

## Official references

- [Connect to your database](https://supabase.com/docs/guides/database/connecting-to-postgres)
- [Postgres SSL Enforcement](https://supabase.com/docs/guides/platform/ssl-enforcement)
- [Database token access for Trusted Partners](https://supabase.com/docs/guides/integrations/build-a-supabase-oauth-integration/database-token-access-for-trusted-partners)
