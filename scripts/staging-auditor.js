/* eslint-disable @typescript-eslint/no-require-imports */
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const tls = require('node:tls');
const { Client } = require('pg');

const STAGING_PROJECT_REF = 'hyrywxocvjnbdzwojfds';
const STAGING_POOLER_HOST = 'aws-1-eu-north-1.pooler.supabase.com';
const STAGING_ROLE = 'chessarena_preflight_ro';
const STAGING_USER = `${STAGING_ROLE}.${STAGING_PROJECT_REF}`;
const DATABASE_NAME = 'postgres';
const POOLER_PORT = 5432;
const MAX_STDIN_BYTES = 16 * 1024;

const CATALOG_QUERIES = Object.freeze([
  Object.freeze({
    id: 'required_table_columns',
    sql: `
      SELECT n.nspname AS schema_name,
             c.relname AS table_name,
             a.attname AS column_name,
             pg_catalog.format_type(a.atttypid, a.atttypmod) AS column_type
      FROM pg_catalog.pg_class AS c
      JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
      LEFT JOIN pg_catalog.pg_attribute AS a ON a.attrelid = c.oid
      WHERE n.nspname = 'public'
        AND c.relname = ANY (ARRAY['profiles', 'games', 'matchmaking_queue',
                                    'game_invitations', 'shareable_game_challenges']::name[])
        AND (a.attnum > 0 OR a.attnum IS NULL)
        AND NOT COALESCE(a.attisdropped, FALSE)
      ORDER BY c.relname, a.attnum
    `,
  }),
  Object.freeze({
    id: 'function_definitions_and_acl',
    sql: `
      SELECT n.nspname AS schema_name,
             p.proname AS function_name,
             pg_catalog.pg_get_function_identity_arguments(p.oid) AS identity_arguments,
             pg_catalog.pg_get_userbyid(p.proowner) AS owner_name,
             p.prosecdef AS security_definer,
             p.proconfig AS function_settings,
             p.proacl::text AS acl,
             pg_catalog.pg_get_functiondef(p.oid) AS definition
      FROM pg_catalog.pg_proc AS p
      JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public'
        AND p.proname = ANY (ARRAY['join_matchmaking',
                                   'accept_shareable_game_challenge',
                                   'respond_game_invitation']::name[])
      ORDER BY p.proname, identity_arguments
    `,
  }),
  Object.freeze({
    id: 'effective_function_execute',
    sql: `
      SELECT n.nspname AS schema_name,
             p.proname AS function_name,
             pg_catalog.pg_get_function_identity_arguments(p.oid) AS identity_arguments,
             pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_can_execute,
             pg_catalog.has_function_privilege(current_user, p.oid, 'EXECUTE') AS auditor_can_execute
      FROM pg_catalog.pg_proc AS p
      JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
      WHERE n.nspname NOT IN ('pg_catalog', 'information_schema')
        AND n.nspname !~ '^pg_'
      ORDER BY n.nspname, p.proname, identity_arguments
    `,
  }),
  Object.freeze({
    id: 'table_rls_and_ownership',
    sql: `
      SELECT n.nspname AS schema_name,
             c.relname AS table_name,
             pg_catalog.pg_get_userbyid(c.relowner) AS owner_name,
             c.relrowsecurity AS rls_enabled,
             c.relforcerowsecurity AS rls_forced
      FROM pg_catalog.pg_class AS c
      JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'
        AND c.relname = ANY (ARRAY['profiles', 'games', 'matchmaking_queue',
                                    'game_invitations', 'shareable_game_challenges']::name[])
        AND c.relkind IN ('r', 'p', 'v')
      ORDER BY c.relname
    `,
  }),
  Object.freeze({
    id: 'table_policies',
    sql: `
      SELECT schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
      FROM pg_catalog.pg_policies
      WHERE schemaname = 'public'
        AND tablename = ANY (ARRAY['profiles', 'games', 'matchmaking_queue',
                                   'game_invitations', 'shareable_game_challenges'])
      ORDER BY tablename, policyname
    `,
  }),
  Object.freeze({
    id: 'effective_application_table_select',
    sql: `
      SELECT n.nspname AS schema_name,
             c.relname AS relation_name,
             c.relkind AS relation_kind,
             pg_catalog.has_table_privilege(current_user, c.oid, 'SELECT') AS can_select
      FROM pg_catalog.pg_class AS c
      JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
      WHERE n.nspname NOT IN ('pg_catalog', 'information_schema')
        AND n.nspname !~ '^pg_'
        AND c.relkind IN ('r', 'p', 'v', 'm', 'f')
      ORDER BY n.nspname, c.relname
    `,
  }),
  Object.freeze({
    id: 'effective_application_column_select',
    sql: `
      SELECT n.nspname AS schema_name,
             c.relname AS relation_name,
             a.attname AS column_name,
             pg_catalog.has_column_privilege(current_user, c.oid, a.attnum, 'SELECT') AS can_select
      FROM pg_catalog.pg_class AS c
      JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
      JOIN pg_catalog.pg_attribute AS a ON a.attrelid = c.oid
      WHERE n.nspname NOT IN ('pg_catalog', 'information_schema')
        AND n.nspname !~ '^pg_'
        AND c.relkind IN ('r', 'p', 'v', 'm', 'f')
        AND a.attnum > 0
        AND NOT a.attisdropped
        AND pg_catalog.has_column_privilege(current_user, c.oid, a.attnum, 'SELECT')
      ORDER BY n.nspname, c.relname, a.attnum
    `,
  }),
  Object.freeze({
    id: 'application_game_creation_functions',
    sql: `
      SELECT n.nspname AS schema_name,
             p.proname AS function_name,
             pg_catalog.pg_get_userbyid(p.proowner) AS owner_name,
             p.prosecdef AS security_definer,
             pg_catalog.pg_get_functiondef(p.oid) AS definition
      FROM pg_catalog.pg_proc AS p
      JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
      WHERE n.nspname NOT IN ('pg_catalog', 'information_schema')
        AND n.nspname !~ '^pg_'
        AND p.prosrc ILIKE '%insert%'
        AND p.prosrc ILIKE '%games%'
      ORDER BY n.nspname, p.proname
    `,
  }),
]);

function assert(condition, message) {
  if (!condition) throw new SafeAuditError(message);
}

class SafeAuditError extends Error {
  constructor(message) {
    super(message);
    this.name = 'SafeAuditError';
  }
}

function getLocalPaths(localAppData = process.env.LOCALAPPDATA) {
  assert(localAppData && path.isAbsolute(localAppData), 'The current Windows local profile path is unavailable.');
  return {
    configPath: path.join(localAppData, 'ChessArena', 'auditor', 'staging-auditor.config.json'),
    caPath: path.join(localAppData, 'ChessArena', 'certs', 'supabase-root.crt'),
  };
}

function readAuditorConfig({ localAppData = process.env.LOCALAPPDATA, readFile = fs.readFileSync } = {}) {
  const { configPath, caPath } = getLocalPaths(localAppData);
  let config;
  try {
    config = JSON.parse(readFile(configPath, 'utf8'));
  } catch {
    throw new Error('The local Staging auditor configuration is missing or invalid.');
  }

  assert(config && typeof config === 'object' && !Array.isArray(config), 'The auditor configuration must be a JSON object.');
  assert(
    Object.keys(config).length === 2 &&
      Object.prototype.hasOwnProperty.call(config, 'poolerHost') &&
      Object.prototype.hasOwnProperty.call(config, 'caSha256'),
    'The auditor configuration must contain only poolerHost and caSha256.'
  );
  assert(
    typeof config.poolerHost === 'string' && config.poolerHost === config.poolerHost.toLowerCase(),
    'poolerHost must be copied exactly from the Staging Dashboard Connect panel.'
  );
  assert(
    /^[a-z0-9]+(?:-[a-z0-9]+)*\.pooler\.supabase\.com$/.test(config.poolerHost),
    'poolerHost must be the exact shared-pooler hostname copied from the Staging Dashboard Connect panel.'
  );
  assert(
    config.poolerHost === STAGING_POOLER_HOST,
    'poolerHost does not match the verified Staging Dashboard Connect hostname.'
  );
  assert(
    typeof config.caSha256 === 'string' && /^[a-f0-9]{64}$/i.test(config.caSha256),
    'caSha256 must be the reviewed SHA-256 pin for the Staging Supabase CA file.'
  );

  return Object.freeze({
    projectRef: STAGING_PROJECT_REF,
    host: config.poolerHost,
    port: POOLER_PORT,
    database: DATABASE_NAME,
    user: STAGING_USER,
    role: STAGING_ROLE,
    caPath,
    caSha256: config.caSha256.toLowerCase(),
    configPath,
  });
}

function readVerifiedCa(config, readFile = fs.readFileSync) {
  let caBytes;
  try {
    caBytes = readFile(config.caPath);
  } catch {
    throw new Error('The locally installed Supabase CA certificate is unavailable.');
  }
  assert(Buffer.isBuffer(caBytes), 'The Supabase CA certificate must be read as bytes.');

  const digest = crypto.createHash('sha256').update(caBytes).digest('hex');
  assert(digest === config.caSha256, 'The Supabase CA SHA-256 pin does not match; connection refused.');

  const pem = caBytes.toString('ascii');
  const certificates = [...pem.matchAll(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g)];
  assert(certificates.length === 1, 'The Supabase CA file must contain exactly one PEM certificate.');
  assert(
    pem.replace(certificates[0][0], '').trim() === '',
    'The Supabase CA file contains unexpected data.'
  );

  let certificate;
  try {
    certificate = new crypto.X509Certificate(certificates[0][0]);
  } catch {
    throw new Error('The Supabase CA PEM certificate is invalid.');
  }
  assert(certificate.ca, 'The configured certificate is not a CA certificate.');
  assert(
    Date.parse(certificate.validFrom) <= Date.now() && Date.parse(certificate.validTo) > Date.now(),
    'The configured Supabase CA certificate is outside its validity period.'
  );

  return certificates[0][0];
}

function createTlsOptions(config, ca) {
  return {
    ca,
    rejectUnauthorized: true,
    servername: config.host,
    checkServerIdentity: tls.checkServerIdentity,
  };
}

function validateDatabaseIdentity(row) {
  assert(row && row.database_name === DATABASE_NAME, 'Connected database identity did not match the auditor target.');
  assert(row.current_user === STAGING_ROLE, 'Connected role did not match the Staging auditor role.');
  const version = Number(row.server_version_num);
  assert(Number.isInteger(version) && version >= 150000, 'The Staging database must be PostgreSQL 15 or newer.');
}

function parsePasswordPayload(bytes) {
  assert(Buffer.isBuffer(bytes) && bytes.length > 0 && bytes.length <= MAX_STDIN_BYTES, 'A bounded password payload is required on standard input.');
  let payload;
  try {
    payload = JSON.parse(bytes.toString('utf8'));
  } catch {
    throw new Error('The password input was not valid JSON.');
  }
  assert(
    payload && typeof payload === 'object' && !Array.isArray(payload) &&
      Object.keys(payload).length === 1 && typeof payload.password === 'string' && payload.password.length > 0,
    'Standard input must contain only a non-empty password field.'
  );
  return payload.password;
}

async function readPasswordFromStdin(input = process.stdin) {
  const chunks = [];
  let totalLength = 0;
  let payloadBytes;
  try {
    for await (const chunk of input) {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      chunks.push(buffer);
      totalLength += buffer.length;
      assert(totalLength <= MAX_STDIN_BYTES, 'The password input exceeded the allowed size.');
    }
    payloadBytes = Buffer.concat(chunks);
    return parsePasswordPayload(payloadBytes);
  } finally {
    for (const chunk of chunks) chunk.fill(0);
    if (payloadBytes) payloadBytes.fill(0);
  }
}

function assertNoApplicationDataRead(results) {
  const tableRead = results.effective_application_table_select.some((row) => row.can_select);
  const columnRead = results.effective_application_column_select.length > 0;
  const functionExecute = results.effective_function_execute.some((row) => row.auditor_can_execute);
  assert(
    !tableRead && !columnRead && !functionExecute,
    'The auditor has effective application-data or application-function privileges; audit stopped.'
  );
}

async function runAudit() {
  const config = readAuditorConfig({ localAppData: process.env.LOCALAPPDATA });
  const ca = readVerifiedCa(config);
  let password = await readPasswordFromStdin();
  const client = new Client({
    host: config.host,
    port: config.port,
    database: config.database,
    user: config.user,
    password,
    application_name: `chessarena-staging-auditor-${config.projectRef}`,
    connectionTimeoutMillis: 10000,
    statement_timeout: 15000,
    ssl: createTlsOptions(config, ca),
  });
  let connected = false;
  let transactionOpen = false;

  try {
    await client.connect();
    connected = true;
    await client.query('BEGIN READ ONLY');
    transactionOpen = true;

    const identity = await client.query(
      "SELECT current_database() AS database_name, current_user, current_setting('server_version_num') AS server_version_num"
    );
    validateDatabaseIdentity(identity.rows[0]);

    const results = {};
    for (const query of CATALOG_QUERIES) {
      const result = await client.query(query.sql);
      results[query.id] = result.rows;
    }
    assertNoApplicationDataRead(results);

    await client.query('COMMIT');
    transactionOpen = false;
    console.log(JSON.stringify({
      projectRef: config.projectRef,
      poolerHost: config.host,
      port: config.port,
      database: config.database,
      role: STAGING_ROLE,
      caSha256: config.caSha256,
      serverVersion: identity.rows[0].server_version_num,
      results,
    }, null, 2));
  } catch (error) {
    if (transactionOpen) {
      try {
        await client.query('ROLLBACK');
      } catch {
        throw new SafeAuditError('Auditor transaction rollback could not be confirmed; stop and inspect before retrying.');
      }
    }
    throw error;
  } finally {
    password = '';
    if (connected) await client.end();
  }
}

if (require.main === module) {
  runAudit().catch((error) => {
    const code = error && typeof error.code === 'string' ? ` (${error.code})` : '';
    const message = error instanceof SafeAuditError ? error.message : 'Connection or catalog audit failed.';
    console.error(`Staging auditor stopped${code}: ${message}`);
    process.exitCode = 1;
  });
}

module.exports = {
  CATALOG_QUERIES,
  STAGING_PROJECT_REF,
  STAGING_ROLE,
  STAGING_USER,
  assertNoApplicationDataRead,
  createTlsOptions,
  parsePasswordPayload,
  readAuditorConfig,
  readPasswordFromStdin,
  readVerifiedCa,
  runAudit,
  validateDatabaseIdentity,
};
