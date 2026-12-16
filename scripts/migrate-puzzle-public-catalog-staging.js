/* eslint-disable @typescript-eslint/no-require-imports */
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { Client } = require('pg');

const STAGING_PROJECT_REF = 'hyrywxocvjnbdzwojfds';
const STAGING_DATABASE_HOST = 'aws-1-eu-north-1.pooler.supabase.com';
const STAGING_DATABASE_USER = `postgres.${STAGING_PROJECT_REF}`;
const STAGING_DATABASE_NAME = 'postgres';
const MIGRATION_PATH = path.resolve(__dirname, '..', 'sql', 'puzzle_public_catalog_view.sql');
const CATALOG_ID = 'verified_lichess_100_v1';
const CATALOG_SOURCE = 'lichess-puzzle-database';
const VIEW_COLUMNS = [
  'id',
  'fen',
  'rating',
  'category',
  'difficulty',
  'themes',
  'source_url',
  'attribution',
  'source_license',
];
const BASE_ALLOWED_COLUMNS = [...VIEW_COLUMNS, 'is_active', 'is_verified'];
const BASE_DENIED_COLUMNS = [
  'created_at',
  'managed_catalog_id',
  'solution_moves',
  'source',
  'source_id',
  'source_game_url',
  'explanation',
  'source_popularity',
  'source_plays',
  'source_rating_deviation',
  'verified_at',
  'engine_verification',
];
const PUBLIC_ROLES = ['anon', 'authenticated'];

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function sha256(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function readTargetConfiguration(env = process.env) {
  assert(
    env.CHESSARENA_STAGING_PROJECT_REF === STAGING_PROJECT_REF,
    'Staging project reference is missing or does not match the pinned target.'
  );
  assert(env.STAGING_DATABASE_USER === STAGING_DATABASE_USER, 'Staging database username is not the pinned project user.');
  assert(env.STAGING_DATABASE_PASSWORD, 'The encrypted Staging database credential was not supplied.');
  assert(env.STAGING_DATABASE_SSL_CA, 'The Staging CA certificate path was not supplied.');
  assert(
    !env.DATABASE_URL && !env.POSTGRES_URL && !env.SUPABASE_DB_URL,
    'Generic database URLs are not accepted by this single-migration runner.'
  );
  if (env.STAGING_DATABASE_HOST) {
    assert(
      env.STAGING_DATABASE_HOST === STAGING_DATABASE_HOST,
      'The configured Staging database host does not match the pinned pooler.'
    );
  }

  for (const variable of ['SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL']) {
    const value = env[variable];
    if (value) {
      assert(
        value === `https://${STAGING_PROJECT_REF}.supabase.co`,
        `${variable} is set to a non-Staging project and must be cleared before preflight.`
      );
    }
  }

  const expectedCaPath = path.resolve(
    env.LOCALAPPDATA || '',
    'ChessArena',
    'certs',
    'supabase-prod-ca-2021.crt'
  );
  assert(
    path.resolve(env.STAGING_DATABASE_SSL_CA) === expectedCaPath,
    'The CA path does not match the locally configured Supabase trust certificate.'
  );
  assert(fs.existsSync(expectedCaPath), 'The configured Staging CA certificate does not exist.');

  const ca = fs.readFileSync(expectedCaPath, 'utf8');
  assert(ca.includes('-----BEGIN CERTIFICATE-----'), 'The configured CA file is not a PEM certificate.');

  return {
    host: STAGING_DATABASE_HOST,
    port: 5432,
    database: STAGING_DATABASE_NAME,
    user: STAGING_DATABASE_USER,
    password: env.STAGING_DATABASE_PASSWORD,
    application_name: `chessarena-puzzle-catalog-staging-${STAGING_PROJECT_REF}`,
    ssl: { rejectUnauthorized: true, ca },
    connectionTimeoutMillis: 10000,
  };
}

function readSingleMigration() {
  const sql = fs.readFileSync(MIGRATION_PATH, 'utf8');
  assert(/^\s*--[\s\S]*?\bBEGIN;\s*/i.test(sql), 'The migration must start with its transaction.');
  assert(/\bCOMMIT;\s*$/.test(sql), 'The migration must end with COMMIT.');
  assert(
    !/\b(?:INSERT\s+INTO|UPDATE\s+public\.puzzles|DELETE\s+FROM|TRUNCATE)\b/i.test(sql),
    'The approved migration must not change puzzle data.'
  );
  assert(
    !/scvlesqzxkpijukxzfof/i.test(sql),
    'The migration contains a forbidden Production project reference.'
  );
  return { sql, digest: sha256(sql) };
}

async function getIdentity(client) {
  const result = await client.query(`
    SELECT
      current_database() AS database_name,
      current_user AS database_user,
      current_setting('server_version_num')::INTEGER AS server_version_num
  `);
  return result.rows[0];
}

async function getPuzzleCounts(client) {
  const result = await client.query(
    `SELECT
       COUNT(*)::INTEGER AS total,
       COUNT(*) FILTER (
         WHERE managed_catalog_id = $1
           AND source = $2
           AND is_active IS TRUE
           AND is_verified IS TRUE
       )::INTEGER AS managed_active_verified
     FROM public.puzzles`,
    [CATALOG_ID, CATALOG_SOURCE]
  );
  return result.rows[0];
}

async function runPreflight(client, migration) {
  const identity = await getIdentity(client);
  assert(identity.database_name === STAGING_DATABASE_NAME, 'Connected database is not the expected Staging postgres database.');
  assert(
    Math.floor(identity.server_version_num / 10000) >= 15,
    `PostgreSQL 15 or newer is required; server_version_num=${identity.server_version_num}.`
  );
  console.log(`PASS: pinned Staging pooler/user route; database=${identity.database_name}; PostgreSQL major=${Math.floor(identity.server_version_num / 10000)}.`);

  const relation = await client.query(`
    SELECT
      c.relkind,
      c.relrowsecurity,
      pg_get_userbyid(c.relowner) = current_user AS is_table_owner,
      r.rolsuper AS is_superuser,
      has_schema_privilege(current_user, 'public', 'CREATE') AS can_create_in_public
    FROM pg_class AS c
    JOIN pg_namespace AS n ON n.oid = c.relnamespace
    JOIN pg_roles AS r ON r.rolname = current_user
    WHERE n.nspname = 'public' AND c.relname = 'puzzles'
  `);
  assert(relation.rowCount === 1 && relation.rows[0].relkind === 'r', 'Required public.puzzles table is missing or is not a table.');
  assert(relation.rows[0].relrowsecurity, 'Row-level security is not enabled on public.puzzles.');
  assert(
    relation.rows[0].is_table_owner || relation.rows[0].is_superuser,
    'The connected Staging role is not the puzzles table owner or a superuser.'
  );
  assert(relation.rows[0].can_create_in_public, 'The connected Staging role cannot create the public view.');
  console.log('PASS: puzzle table, RLS, and migration-role DDL privileges.');

  const requiredColumns = [...new Set([...BASE_ALLOWED_COLUMNS, ...BASE_DENIED_COLUMNS])];
  const columns = await client.query(
    `SELECT column_name
     FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'puzzles'
       AND column_name = ANY($1::TEXT[])`,
    [requiredColumns]
  );
  const foundColumns = new Set(columns.rows.map((row) => row.column_name));
  assert(
    requiredColumns.every((column) => foundColumns.has(column)),
    `Required puzzle columns are missing: ${requiredColumns.filter((column) => !foundColumns.has(column)).join(', ')}.`
  );
  console.log('PASS: required catalog, predicate, and protected columns exist.');

  const roles = await client.query(
    'SELECT rolname FROM pg_roles WHERE rolname = ANY($1::TEXT[])',
    [PUBLIC_ROLES]
  );
  assert(roles.rowCount === PUBLIC_ROLES.length, 'The anon or authenticated role is missing.');

  const policies = await client.query(`
    SELECT policyname, permissive, cmd
    FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'puzzles'
  `);
  assert(
    policies.rows.some((policy) => (
      policy.policyname === 'Puzzles public'
      && policy.permissive === 'PERMISSIVE'
      && policy.cmd === 'SELECT'
    )),
    'The expected permissive Puzzles public SELECT policy is missing.'
  );
  assert(
    !policies.rows.some((policy) => policy.policyname === 'Public puzzle catalog only active verified'),
    'The catalog restrictive policy already exists; stop and inspect the unexpected state.'
  );
  assert(
    !policies.rows.some((policy) => policy.permissive === 'RESTRICTIVE' && policy.cmd === 'SELECT'),
    'An unexpected restrictive puzzle SELECT policy may block visibility; inspect before applying.'
  );
  console.log('PASS: expected existing public SELECT policy; no conflicting restrictive SELECT policy.');

  const view = await client.query(`SELECT to_regclass('public.public_puzzle_catalog')::TEXT AS view_name`);
  assert(!view.rows[0].view_name, 'The public catalog view already exists; refusing to replace an unexpected object.');

  const schemaAccess = await client.query(
    `SELECT
       has_schema_privilege('anon', 'public', 'USAGE') AS anon_usage,
       has_schema_privilege('authenticated', 'public', 'USAGE') AS authenticated_usage,
       has_table_privilege('anon', 'public.puzzles', 'SELECT') AS anon_table_select,
       has_table_privilege('authenticated', 'public.puzzles', 'SELECT') AS authenticated_table_select,
       has_column_privilege('anon', 'public.puzzles', 'solution_moves', 'SELECT') AS anon_solution,
       has_column_privilege('authenticated', 'public.puzzles', 'solution_moves', 'SELECT') AS authenticated_solution,
       has_column_privilege('anon', 'public.puzzles', 'explanation', 'SELECT') AS anon_explanation,
       has_column_privilege('authenticated', 'public.puzzles', 'explanation', 'SELECT') AS authenticated_explanation,
       has_column_privilege('anon', 'public.puzzles', 'engine_verification', 'SELECT') AS anon_engine,
       has_column_privilege('authenticated', 'public.puzzles', 'engine_verification', 'SELECT') AS authenticated_engine`
  );
  const access = schemaAccess.rows[0];
  assert(access.anon_usage && access.authenticated_usage, 'Public roles lack usage on the public schema.');
  assert(!access.anon_table_select && !access.authenticated_table_select, 'A public role currently has table-level puzzle SELECT.');
  assert(
    !access.anon_solution && !access.authenticated_solution
      && !access.anon_explanation && !access.authenticated_explanation
      && !access.anon_engine && !access.authenticated_engine,
    'A public role currently has a sensitive puzzle-column grant; stop to inspect inherited grants.'
  );
  console.log('PASS: no effective table-level or sensitive-column SELECT for public roles.');

  const counts = await getPuzzleCounts(client);
  assert(counts.managed_active_verified === 100, `Expected 100 active verified managed puzzles; found ${counts.managed_active_verified}.`);

  for (const role of PUBLIC_ROLES) {
    await client.query(`SET ROLE ${role}`);
    try {
      const currentRole = await client.query('SELECT current_user AS role_name');
      assert(currentRole.rows[0].role_name === role, `Could not establish the ${role} role for verification.`);
    } finally {
      await client.query('RESET ROLE');
    }
  }
  console.log(`PASS: baseline puzzle counts (total=${counts.total}, managed active verified=${counts.managed_active_verified}) and role switching.`);
  console.log(`PASS: exact migration file only; SHA-256=${migration.digest}.`);
  return { totalPuzzleCount: counts.total, managedCount: counts.managed_active_verified };
}

async function expectPermissionDenied(client, sql, label) {
  try {
    await client.query(sql);
  } catch (error) {
    if (error && error.code === '42501') return;
    throw error;
  }
  throw new Error(`Public role unexpectedly accessed ${label}.`);
}

async function verifyPublicRole(client, role, expectedViewCount) {
  await client.query(`SET ROLE ${role}`);
  try {
    const safeSelection = `SELECT ${VIEW_COLUMNS.join(', ')} FROM public.public_puzzle_catalog LIMIT 0`;
    await client.query(safeSelection);

    const visibility = await client.query(`
      SELECT
        (SELECT COUNT(*)::INTEGER FROM public.public_puzzle_catalog) AS view_count,
        (SELECT COUNT(*)::INTEGER
         FROM public.puzzles
         WHERE is_active IS NOT TRUE OR is_verified IS NOT TRUE) AS noncatalog_count
    `);
    assert(
      visibility.rows[0].view_count === expectedViewCount && expectedViewCount >= 100,
      `${role} could not see the expected public puzzle catalog rows.`
    );
    assert(visibility.rows[0].noncatalog_count === 0, `${role} can see inactive or unverified puzzle rows.`);

    await expectPermissionDenied(client, 'SELECT solution_moves FROM public.puzzles LIMIT 0', `${role} solution_moves`);
    await expectPermissionDenied(client, 'SELECT explanation FROM public.puzzles LIMIT 0', `${role} explanation`);
    await expectPermissionDenied(client, 'SELECT engine_verification FROM public.puzzles LIMIT 0', `${role} engine_verification`);
    await expectPermissionDenied(client, 'SELECT * FROM public.puzzles LIMIT 0', `${role} unrestricted puzzle-table columns`);
    return visibility.rows[0];
  } finally {
    await client.query('RESET ROLE');
  }
}

async function verifyAfterMigration(client, baseline) {
  const identity = await getIdentity(client);
  assert(identity.database_name === STAGING_DATABASE_NAME, 'Post-migration database identity changed unexpectedly.');

  const view = await client.query(`
    SELECT c.relkind, c.reloptions, pg_get_viewdef(c.oid, TRUE) AS definition
    FROM pg_class AS c
    JOIN pg_namespace AS n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname = 'public_puzzle_catalog'
  `);
  assert(view.rowCount === 1 && view.rows[0].relkind === 'v', 'The public puzzle catalog view was not created.');
  const options = new Set(view.rows[0].reloptions || []);
  assert(options.has('security_barrier=true') && options.has('security_invoker=true'), 'The view security options are incorrect.');
  assert(
    /is_active\s*=\s*true/i.test(view.rows[0].definition)
      && /is_verified\s*=\s*true/i.test(view.rows[0].definition),
    'The view definition does not filter to active and verified puzzles.'
  );

  const viewColumns = await client.query(`
    SELECT column_name
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'public_puzzle_catalog'
    ORDER BY ordinal_position
  `);
  assert(
    JSON.stringify(viewColumns.rows.map((row) => row.column_name)) === JSON.stringify(VIEW_COLUMNS),
    'The public view does not expose exactly the approved catalog columns.'
  );

  const rlsPolicy = await client.query(`
    SELECT c.relrowsecurity,
           EXISTS (
             SELECT 1 FROM pg_policies AS p
             WHERE p.schemaname = 'public'
               AND p.tablename = 'puzzles'
               AND p.policyname = 'Public puzzle catalog only active verified'
               AND p.permissive = 'RESTRICTIVE'
               AND p.cmd = 'SELECT'
               AND p.qual ILIKE '%is_active%'
               AND p.qual ILIKE '%is_verified%'
           ) AS restrictive_policy_exists
    FROM pg_class AS c
    JOIN pg_namespace AS n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname = 'puzzles'
  `);
  assert(
    rlsPolicy.rowCount === 1 && rlsPolicy.rows[0].relrowsecurity && rlsPolicy.rows[0].restrictive_policy_exists,
    'RLS or the active/verified restrictive policy is missing.'
  );

  const privilegeResult = await client.query(
    `SELECT
       role_name,
       has_table_privilege(role_name, 'public.puzzles', 'SELECT') AS base_table_select,
       has_table_privilege(role_name, 'public.public_puzzle_catalog', 'SELECT') AS view_select,
       has_schema_privilege(role_name, 'public', 'USAGE') AS schema_usage,
       (SELECT bool_and(has_column_privilege(target_roles.role_name, 'public.puzzles', allowed.column_name, 'SELECT'))
        FROM unnest($1::TEXT[]) AS allowed(column_name)) AS allowed_base_columns,
       (SELECT bool_and(NOT has_column_privilege(target_roles.role_name, 'public.puzzles', denied.column_name, 'SELECT'))
        FROM unnest($2::TEXT[]) AS denied(column_name)) AS denied_base_columns
     FROM unnest($3::TEXT[]) AS target_roles(role_name)`,
    [BASE_ALLOWED_COLUMNS, BASE_DENIED_COLUMNS, PUBLIC_ROLES]
  );
  for (const role of privilegeResult.rows) {
    assert(!role.base_table_select, `${role.role_name} has table-level SELECT on public.puzzles.`);
    assert(role.view_select && role.schema_usage, `${role.role_name} lacks access to the safe public view.`);
    assert(role.allowed_base_columns && role.denied_base_columns, `${role.role_name} has an incorrect base-column grant set.`);
  }

  const counts = await getPuzzleCounts(client);
  assert(counts.total === baseline.totalPuzzleCount, 'Total puzzle row count changed during the catalog migration.');
  assert(counts.managed_active_verified === baseline.managedCount, 'Managed verified puzzle count changed during the migration.');

  const adminViewCount = await client.query('SELECT COUNT(*)::INTEGER AS count FROM public.public_puzzle_catalog');
  for (const role of PUBLIC_ROLES) {
    const roleResult = await verifyPublicRole(client, role, adminViewCount.rows[0].count);
    console.log(`PASS: ${role} sees ${roleResult.view_count} safe catalog rows; inactive/unverified count=0; sensitive and unrestricted reads denied.`);
  }

  console.log('PASS: view projection/options, RLS policy, privileges, and unchanged puzzle counts.');
}

async function main() {
  const mode = process.argv[2];
  assert(mode === '--preflight' || mode === '--apply', 'Use exactly --preflight or --apply.');
  const config = readTargetConfiguration();
  const migration = readSingleMigration();
  const client = new Client(config);
  let connected = false;

  try {
    await client.connect();
    connected = true;
    const baseline = await runPreflight(client, migration);
    if (mode === '--preflight') {
      console.log('READ-ONLY PREFLIGHT PASSED. No migration SQL was executed.');
      return;
    }

    const currentMigration = readSingleMigration();
    assert(currentMigration.digest === migration.digest, 'The migration file changed after preflight; refusing execution.');
    await client.query(currentMigration.sql);
    console.log('PASS: executed only sql/puzzle_public_catalog_view.sql.');
    await verifyAfterMigration(client, baseline);
    console.log('STAGING PUZZLE CATALOG MIGRATION VERIFIED.');
  } catch (error) {
    const code = error && error.code ? ` (${error.code})` : '';
    throw new Error(`Staging puzzle catalog ${mode === '--apply' ? 'migration' : 'preflight'} stopped${code}: ${error.message}`);
  } finally {
    if (connected) await client.end();
  }
}

if (require.main === module) {
  console.error('This standalone migration path is disabled. Use the guarded Staging migration runner.');
  process.exitCode = 1;
}
