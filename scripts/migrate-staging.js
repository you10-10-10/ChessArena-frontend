/* eslint-disable @typescript-eslint/no-require-imports */
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const tls = require('node:tls');
const { Client } = require('pg');
const { getStagingLock } = require('./migrate/staging.lock');
const {
  formatPreflightSummary,
  runStaticPreflight,
} = require('./migrate/staging-preflight');

const STAGING_PROJECT_REF = getStagingLock().projectRef;
const STAGING_DATABASE_ROLE = 'postgres';
const IDENTITY_TABLE = 'public.chessarena_environment_identity';
const MIGRATION_LEDGER = 'public.chessarena_schema_migrations';
const MIGRATION_FILES = [
  '../sql/schema.sql',
  '../sql/fix_matchmaking_and_seed_puzzles.sql',
  '../sql/player_intelligence.sql',
  '../sql/verified_puzzles_seed.sql',
  '../sql/puzzle_security_and_progress.sql',
  '../sql/puzzle_public_catalog_view.sql',
  '../sql/game_invitations.sql',
  '../sql/shareable_game_challenges.sql',
  '../sql/game_read_access.sql',
];

const APPLICATION_RELATIONS = [
  'profiles',
  'user_preferences',
  'games',
  'game_moves',
  'tournaments',
  'tournament_players',
  'tournament_invitations',
  'puzzles',
  'puzzle_progress',
  'leaderboard',
  'friendships',
  'direct_messages',
  'matchmaking_queue',
  'clubs',
  'club_members',
  'player_ratings',
  'rating_history',
  'achievements',
  'player_achievements',
  'opening_statistics',
  'puzzle_ratings',
  'puzzle_attempts',
  'public_puzzle_catalog',
  'game_invitations',
  'shareable_game_challenges',
];

const CORE_RELATIONS = ['profiles', 'games', 'puzzles'];

function buildStagingConnectionConfig(env = {}) {
  const preflight = runStaticPreflight(env);

  return {
    host: preflight.connection.host,
    port: preflight.connection.port,
    database: preflight.connection.database,
    user: preflight.connection.user,
    role: STAGING_DATABASE_ROLE,
    password: preflight.connection.password,
    sslCaPath: preflight.sslRootCert,
    sslCaSha256: preflight.caSha256,
    application_name: `chessarena-staging-migration-${STAGING_PROJECT_REF}`,
  };
}

function readMigrations() {
  return MIGRATION_FILES
    .map((file, index) => {
      const sql = fs.readFileSync(path.join(__dirname, file), 'utf8');
      return {
        ordinal: index + 1,
        name: path.basename(file),
        sql,
        checksum: crypto.createHash('sha256').update(sql, 'utf8').digest('hex'),
      };
    });
}

function readVerifiedCa(config) {
  const caBytes = fs.readFileSync(config.sslCaPath);
  const digest = crypto.createHash('sha256').update(caBytes).digest('hex');
  if (digest !== config.sslCaSha256) {
    throw new Error('The staging CA SHA-256 pin does not match; connection refused.');
  }

  const pem = caBytes.toString('utf8');
  const certificates = [...pem.matchAll(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g)];
  if (certificates.length !== 1 || pem.replace(certificates[0]?.[0] || '', '').trim() !== '') {
    throw new Error('The staging CA file must contain exactly one PEM certificate.');
  }

  let certificate;
  try {
    certificate = new crypto.X509Certificate(certificates[0][0]);
  } catch {
    throw new Error('The staging CA PEM certificate is invalid.');
  }
  if (!certificate.ca || Date.parse(certificate.validFrom) > Date.now() || Date.parse(certificate.validTo) <= Date.now()) {
    throw new Error('The staging CA certificate is not a currently valid CA certificate.');
  }
  return certificates[0][0];
}

function validateDatabaseIdentity(row) {
  if (!row || row.database_name !== 'postgres') {
    throw new Error('Connected database did not match the pinned Staging database name.');
  }
  if (row.current_user !== STAGING_DATABASE_ROLE) {
    throw new Error('Connected database role did not match the expected Staging administrator role.');
  }
  const serverVersion = Number(row.server_version_num);
  if (!Number.isInteger(serverVersion) || serverVersion < 150000) {
    throw new Error('Staging requires PostgreSQL 15 or newer.');
  }
  if (
    row.public_schema_exists !== true ||
    row.auth_schema_exists !== true ||
    row.auth_uid_exists !== true ||
    row.uuid_generator_exists !== true ||
    row.uuid_ossp_available !== true ||
    row.anon_role_exists !== true ||
    row.authenticated_role_exists !== true ||
    row.service_role_exists !== true
  ) {
    throw new Error('Connected database is missing required Supabase schemas, roles, or extensions.');
  }
}

function validateIdentityMarker(rows) {
  if (!Array.isArray(rows) || rows.length !== 1) {
    throw new Error('A single independently provisioned Staging identity marker is required.');
  }
  const marker = rows[0];
  if (marker.environment !== 'staging' || marker.project_ref !== STAGING_PROJECT_REF) {
    throw new Error('Connected database Staging identity marker did not match the pinned project.');
  }
  if (marker.table_owner !== STAGING_DATABASE_ROLE) {
    throw new Error('The Staging identity marker must be owned by the pinned database administrator.');
  }
  if (
    marker.anon_can_write !== false ||
    marker.authenticated_can_write !== false ||
    marker.service_role_can_write !== false
  ) {
    throw new Error('Application roles must not be able to modify the Staging identity marker.');
  }
}

function validateMigrationHistory(rows, migrations) {
  if (!Array.isArray(rows) || rows.length > migrations.length) {
    throw new Error('Migration ledger contains an invalid number of entries.');
  }
  rows.forEach((row, index) => {
    const expected = migrations[index];
    if (
      Number(row.ordinal) !== expected.ordinal ||
      row.migration_name !== expected.name ||
      row.checksum !== expected.checksum ||
      row.project_ref !== STAGING_PROJECT_REF
    ) {
      throw new Error('Migration ledger order, checksum, or project identity mismatch; refusing to continue.');
    }
  });
  return migrations.slice(rows.length);
}

function validateSchemaPreflight({ migrationLedgerExists, existingApplicationObjects, appliedCount, migrations }) {
  if (
    typeof migrationLedgerExists !== 'boolean' ||
    !Array.isArray(existingApplicationObjects) ||
    !Number.isInteger(appliedCount)
  ) {
    throw new Error('Staging schema preflight returned invalid metadata.');
  }
  if (!migrationLedgerExists && existingApplicationObjects.length > 0) {
    throw new Error('Untracked ChessArena schema objects exist; refusing to migrate a non-empty or partially migrated database.');
  }
  if (appliedCount === 0 && existingApplicationObjects.length > 0) {
    throw new Error('ChessArena schema objects exist without migration history; refusing to adopt them automatically.');
  }
  if (appliedCount > 0 && CORE_RELATIONS.some((name) => !existingApplicationObjects.includes(name))) {
    throw new Error('Tracked Staging schema is missing a core relation; inspect it before retrying.');
  }
  if (
    appliedCount === migrations.length &&
    APPLICATION_RELATIONS.some((name) => !existingApplicationObjects.includes(name))
  ) {
    throw new Error('Completed migration history does not match the current schema; inspect it before retrying.');
  }
}

const DATABASE_IDENTITY_QUERY = `
  SELECT current_database() AS database_name,
         current_user AS current_user,
         current_setting('server_version_num') AS server_version_num,
         to_regnamespace('public') IS NOT NULL AS public_schema_exists,
         to_regnamespace('auth') IS NOT NULL AS auth_schema_exists,
         to_regprocedure('auth.uid()') IS NOT NULL AS auth_uid_exists,
         to_regprocedure('gen_random_uuid()') IS NOT NULL AS uuid_generator_exists,
         EXISTS (SELECT 1 FROM pg_catalog.pg_available_extensions WHERE name = 'uuid-ossp') AS uuid_ossp_available,
         EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'anon') AS anon_role_exists,
         EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'authenticated') AS authenticated_role_exists,
         EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'service_role') AS service_role_exists
`;

const IDENTITY_MARKER_QUERY = `
  SELECT marker.environment,
         marker.project_ref,
         pg_catalog.pg_get_userbyid(relation.relowner) AS table_owner,
         pg_catalog.has_table_privilege('anon', relation.oid, 'INSERT')
           OR pg_catalog.has_table_privilege('anon', relation.oid, 'UPDATE')
           OR pg_catalog.has_table_privilege('anon', relation.oid, 'DELETE')
           OR pg_catalog.has_table_privilege('anon', relation.oid, 'TRUNCATE') AS anon_can_write,
         pg_catalog.has_table_privilege('authenticated', relation.oid, 'INSERT')
           OR pg_catalog.has_table_privilege('authenticated', relation.oid, 'UPDATE')
           OR pg_catalog.has_table_privilege('authenticated', relation.oid, 'DELETE')
           OR pg_catalog.has_table_privilege('authenticated', relation.oid, 'TRUNCATE') AS authenticated_can_write,
         pg_catalog.has_table_privilege('service_role', relation.oid, 'INSERT')
           OR pg_catalog.has_table_privilege('service_role', relation.oid, 'UPDATE')
           OR pg_catalog.has_table_privilege('service_role', relation.oid, 'DELETE')
           OR pg_catalog.has_table_privilege('service_role', relation.oid, 'TRUNCATE') AS service_role_can_write
  FROM ${IDENTITY_TABLE} AS marker
  JOIN pg_catalog.pg_class AS relation
    ON relation.oid = '${IDENTITY_TABLE}'::regclass
   AND relation.relkind = 'r'
`;

const SCHEMA_PREFLIGHT_QUERY = `
  SELECT pg_catalog.to_regclass('${MIGRATION_LEDGER}') IS NOT NULL AS migration_ledger_exists,
         ARRAY(
           SELECT object_name
           FROM pg_catalog.unnest($1::text[]) AS objects(object_name)
           WHERE pg_catalog.to_regclass(pg_catalog.format('public.%I', object_name)) IS NOT NULL
         ) AS existing_application_objects
`;

const LEDGER_PRIVILEGE_QUERY = `
  SELECT pg_catalog.pg_get_userbyid(relation.relowner) AS table_owner,
         pg_catalog.has_table_privilege('anon', relation.oid, 'SELECT')
           OR pg_catalog.has_table_privilege('anon', relation.oid, 'INSERT')
           OR pg_catalog.has_table_privilege('anon', relation.oid, 'UPDATE')
           OR pg_catalog.has_table_privilege('anon', relation.oid, 'DELETE')
           OR pg_catalog.has_table_privilege('anon', relation.oid, 'TRUNCATE') AS anon_has_access,
         pg_catalog.has_table_privilege('authenticated', relation.oid, 'SELECT')
           OR pg_catalog.has_table_privilege('authenticated', relation.oid, 'INSERT')
           OR pg_catalog.has_table_privilege('authenticated', relation.oid, 'UPDATE')
           OR pg_catalog.has_table_privilege('authenticated', relation.oid, 'DELETE')
           OR pg_catalog.has_table_privilege('authenticated', relation.oid, 'TRUNCATE') AS authenticated_has_access,
         pg_catalog.has_table_privilege('service_role', relation.oid, 'SELECT')
           OR pg_catalog.has_table_privilege('service_role', relation.oid, 'INSERT')
           OR pg_catalog.has_table_privilege('service_role', relation.oid, 'UPDATE')
           OR pg_catalog.has_table_privilege('service_role', relation.oid, 'DELETE')
           OR pg_catalog.has_table_privilege('service_role', relation.oid, 'TRUNCATE') AS service_role_has_access
  FROM pg_catalog.pg_class AS relation
  WHERE relation.oid = '${MIGRATION_LEDGER}'::regclass
`;

async function verifyStagingDatabase(client) {
  const identity = await client.query(DATABASE_IDENTITY_QUERY);
  validateDatabaseIdentity(identity.rows[0]);

  let identityMarker;
  try {
    identityMarker = await client.query(IDENTITY_MARKER_QUERY);
  } catch (error) {
    if (error && error.code === '42P01') {
      throw new Error('The independently provisioned Staging identity marker is missing; refusing to continue.');
    }
    throw error;
  }
  validateIdentityMarker(identityMarker.rows);

  const schemaPreflight = await client.query(SCHEMA_PREFLIGHT_QUERY, [APPLICATION_RELATIONS]);
  const preflight = schemaPreflight.rows[0];
  if (!preflight) throw new Error('Staging schema preflight returned no result.');

  let appliedMigrations = [];
  if (preflight.migration_ledger_exists) {
    const ledgerPrivileges = await client.query(LEDGER_PRIVILEGE_QUERY);
    const ledgerAccess = ledgerPrivileges.rows[0];
    if (
      !ledgerAccess ||
      ledgerAccess.table_owner !== STAGING_DATABASE_ROLE ||
      ledgerAccess.anon_has_access !== false ||
      ledgerAccess.authenticated_has_access !== false ||
      ledgerAccess.service_role_has_access !== false
    ) {
      throw new Error('Migration ledger ownership or privileges are unsafe; refusing to continue.');
    }
    const history = await client.query(
      `SELECT ordinal, migration_name, checksum, project_ref
       FROM ${MIGRATION_LEDGER}
       ORDER BY ordinal`
    );
    appliedMigrations = history.rows;
  }

  const migrations = readMigrations();
  const pendingMigrations = validateMigrationHistory(appliedMigrations, migrations);
  const existingApplicationObjects = preflight.existing_application_objects || [];
  validateSchemaPreflight({
    migrationLedgerExists: preflight.migration_ledger_exists,
    existingApplicationObjects,
    appliedCount: appliedMigrations.length,
    migrations,
  });

  return {
    projectRef: STAGING_PROJECT_REF,
    serverVersionMajor: Math.floor(Number(identity.rows[0].server_version_num) / 10000),
    appliedMigrationCount: appliedMigrations.length,
    pendingMigrationCount: pendingMigrations.length,
    pendingMigrations,
  };
}

async function applyPendingMigrations(client, pendingMigrations) {
  await client.query('BEGIN');
  let transactionOpen = true;
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS ${MIGRATION_LEDGER} (
        ordinal INTEGER PRIMARY KEY,
        migration_name TEXT NOT NULL UNIQUE,
        checksum TEXT NOT NULL CHECK (checksum ~ '^[a-f0-9]{64}$'),
        project_ref TEXT NOT NULL CHECK (project_ref = '${STAGING_PROJECT_REF}'),
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await client.query(`ALTER TABLE ${MIGRATION_LEDGER} ENABLE ROW LEVEL SECURITY`);
    await client.query(`REVOKE ALL ON TABLE ${MIGRATION_LEDGER} FROM PUBLIC, anon, authenticated, service_role`);

    for (const migration of pendingMigrations) {
      await client.query(migration.sql);
      await client.query(
        `INSERT INTO ${MIGRATION_LEDGER} (ordinal, migration_name, checksum, project_ref)
         VALUES ($1, $2, $3, $4)`,
        [migration.ordinal, migration.name, migration.checksum, STAGING_PROJECT_REF]
      );
    }
    await client.query('COMMIT');
    transactionOpen = false;
  } catch (error) {
    if (transactionOpen) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackError) {
        const rollbackCode = rollbackError && rollbackError.code ? ` (${rollbackError.code})` : '';
        throw new Error(`Migration failed and rollback could not be confirmed${rollbackCode}. Inspect the database before retrying.`);
      }
    }
    throw error;
  }
}

function sanitizeError(error, password) {
  let message = error instanceof Error ? error.message : String(error);
  if (password) message = message.split(password).join('[REDACTED]');
  return message
    .replace(/(password\s*=\s*)[^\s;,]+/gi, '$1[REDACTED]')
    .replace(/postgres(?:ql)?:\/\/[^\s'"]+/gi, '[REDACTED_CONNECTION_URI]');
}

function redactedError(error, password) {
  const message = sanitizeError(error, password);
  const originalMessage = error instanceof Error ? error.message : String(error);
  if (message === originalMessage) return error;
  const safeError = new Error(message);
  if (error && typeof error === 'object' && error.code) safeError.code = error.code;
  return safeError;
}

async function runMigrations(env = process.env) {
  const config = buildStagingConnectionConfig(env);
  if (env.ALLOW_STAGING_MIGRATE !== '1') {
    throw new Error('Migration execution requires ALLOW_STAGING_MIGRATE=1 after Staging preflight.');
  }
  const migrations = readMigrations();
  const ca = readVerifiedCa(config);

  const client = new Client({
    host: config.host,
    port: config.port,
    database: config.database,
    user: config.user,
    password: config.password,
    application_name: config.application_name,
    ssl: {
      ca,
      rejectUnauthorized: true,
      servername: config.host,
      checkServerIdentity: tls.checkServerIdentity,
    },
  });
  let connected = false;

  try {
    await client.connect();
    connected = true;

    const verification = await verifyStagingDatabase(client);
    const pendingMigrations = verification.pendingMigrations;
    if (pendingMigrations.length === 0) {
      console.log('ChessArena staging migrations are already applied and match their recorded checksums.');
      return;
    }

    await applyPendingMigrations(client, pendingMigrations);
    console.log(`Applied ${pendingMigrations.length} ChessArena staging migration(s) successfully.`);
  } catch (error) {
    throw redactedError(error, config.password);
  } finally {
    if (connected) await client.end();
  }
}

async function runReadOnlyDatabaseCheck(env = process.env) {
  const config = buildStagingConnectionConfig(env);
  const ca = readVerifiedCa(config);
  const client = new Client({
    host: config.host,
    port: config.port,
    database: config.database,
    user: config.user,
    password: config.password,
    application_name: `chessarena-staging-readonly-check-${STAGING_PROJECT_REF}`,
    ssl: {
      ca,
      rejectUnauthorized: true,
      servername: config.host,
      checkServerIdentity: tls.checkServerIdentity,
    },
  });
  let connected = false;
  let transactionOpen = false;

  try {
    await client.connect();
    connected = true;
    await client.query('BEGIN READ ONLY');
    transactionOpen = true;
    const result = await verifyStagingDatabase(client);
    await client.query('COMMIT');
    transactionOpen = false;
    return {
      projectRef: result.projectRef,
      serverVersionMajor: result.serverVersionMajor,
      appliedMigrationCount: result.appliedMigrationCount,
      pendingMigrationCount: result.pendingMigrationCount,
    };
  } catch (error) {
    if (transactionOpen) {
      try {
        await client.query('ROLLBACK');
      } catch {
        throw new Error('Read-only Staging check failed and its transaction could not be closed.');
      }
    }
    throw redactedError(error, config.password);
  } finally {
    if (connected) await client.end();
  }
}

async function main() {
  const mode = process.argv[2] || '--preflight';
  if (mode === '--preflight') {
    const result = runStaticPreflight(process.env);
    console.log(formatPreflightSummary(result));
    return;
  }
  if (mode !== '--apply') {
    throw new Error('Use --preflight or --apply.');
  }

  const result = runStaticPreflight(process.env);
  console.log(formatPreflightSummary(result));
  if (process.env.ALLOW_STAGING_MIGRATE !== '1') {
    throw new Error('Refusing to apply migrations: set ALLOW_STAGING_MIGRATE=1 after reviewing the Staging preflight.');
  }
  await runMigrations(process.env);
}

if (require.main === module) {
  main().catch((error) => {
    const code = error && error.code ? ` (${error.code})` : '';
    console.error(`Staging migration command failed${code}: ${sanitizeError(error)}`);
    process.exitCode = 1;
  });
}

module.exports = {
  MIGRATION_FILES,
  STAGING_PROJECT_REF,
  applyPendingMigrations,
  buildStagingConnectionConfig,
  formatPreflightSummary,
  main,
  readMigrations,
  runReadOnlyDatabaseCheck,
  runStaticPreflight,
  sanitizeError,
  validateDatabaseIdentity,
  validateIdentityMarker,
  validateMigrationHistory,
  validateSchemaPreflight,
  runMigrations,
};
