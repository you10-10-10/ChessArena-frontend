/** @jest-environment node */

/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require('node:fs');
const crypto = require('node:crypto');
const os = require('node:os');
const path = require('node:path');
const {
  applyPendingMigrations,
  MIGRATION_FILES,
  STAGING_PROJECT_REF,
  buildStagingConnectionConfig,
  formatPreflightSummary,
  readMigrations,
  runMigrations,
  runStaticPreflight,
  validateDatabaseIdentity,
  validateIdentityMarker,
  validateMigrationHistory,
  validateSchemaPreflight,
} = require('../scripts/migrate-staging');
const { collectStaticPreflightChecks } = require('../scripts/migrate/staging-preflight');
const { hashCaFile } = require('../scripts/hash-staging-ca');

const repositoryRoot = path.resolve(__dirname, '..');
const readSql = (relativePath: string) => fs.readFileSync(path.join(repositoryRoot, relativePath), 'utf8');
const testCaBytes = Buffer.from('-----BEGIN CERTIFICATE-----\ntest-only\n-----END CERTIFICATE-----\n');
const testCaDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'chessarena-migration-test-'));
const testCaPath = path.join(testCaDirectory, 'staging-ca.pem');
fs.writeFileSync(testCaPath, testCaBytes);
const testCaSha256 = crypto.createHash('sha256').update(testCaBytes).digest('hex');
const readFunctionBody = (sql: string, functionName: string) => {
  const functionStart = sql.indexOf(`CREATE OR REPLACE FUNCTION public.${functionName}(`);
  if (functionStart < 0) throw new Error(`Missing SQL function: ${functionName}`);

  const bodyStart = sql.indexOf('AS $$', functionStart);
  const bodyEnd = sql.indexOf('$$;', bodyStart + 5);
  if (bodyStart < 0 || bodyEnd < 0) throw new Error(`Unable to read SQL function: ${functionName}`);

  return sql.slice(bodyStart + 5, bodyEnd);
};

function validStagingEnvironment(overrides = {}) {
  return {
    SUPABASE_URL: `https://${STAGING_PROJECT_REF}.supabase.co`,
    NEXT_PUBLIC_SUPABASE_URL: `https://${STAGING_PROJECT_REF}.supabase.co`,
    STAGING_POOLER_HOST: 'aws-1-eu-north-1.pooler.supabase.com',
    DATABASE_URL: `postgresql://postgres.${STAGING_PROJECT_REF}:test-only-not-a-real-credential@aws-1-eu-north-1.pooler.supabase.com:5432/postgres?sslmode=verify-full`,
    PGSSLROOTCERT: testCaPath,
    STAGING_CA_SHA256: testCaSha256,
    ALLOW_STAGING_MIGRATE: '0',
    ...overrides,
  };
}

afterAll(() => {
  fs.unlinkSync(testCaPath);
  fs.rmdirSync(testCaDirectory);
});

describe('staging migration safety', () => {
  it('pins the connection to the staging pooler identity and verified TLS', () => {
    const config = buildStagingConnectionConfig(validStagingEnvironment());
    const runner = readSql('scripts/migrate-staging.js');

    expect(config).toMatchObject({
      host: 'aws-1-eu-north-1.pooler.supabase.com',
      port: 5432,
      database: 'postgres',
      user: `postgres.${STAGING_PROJECT_REF}`,
      sslCaPath: testCaPath,
      sslCaSha256: testCaSha256,
    });
    expect(config.application_name).toContain(STAGING_PROJECT_REF);
    expect(config).not.toHaveProperty('connectionString');
    expect(config.password).toBeTruthy();
    expect(runner).not.toMatch(/loadEnvConfig|process\.env\.DATABASE_URL/);
    expect(runner).toMatch(/rejectUnauthorized:\s*true/);
    expect(runner).toMatch(/checkServerIdentity:\s*tls\.checkServerIdentity/);
    expect(runner).toMatch(/current_user AS current_user/);
    expect(runner).toMatch(/public\.chessarena_environment_identity/);
    expect(runner).toMatch(/ALLOW_STAGING_MIGRATE/);
    expect(runner).toMatch(/has_table_privilege\('service_role', relation\.oid, 'TRUNCATE'\)/);
    expect(readSql('staging.env.example')).toMatch(/STAGING_POOLER_HOST=aws-1-eu-north-1\.pooler\.supabase\.com/);
    expect(runner).toMatch(/await client\.query\('BEGIN'\)[\s\S]*for \(const migration of pendingMigrations\)[\s\S]*await client\.query\('COMMIT'\)/);
    expect(runner).toMatch(/await client\.query\('ROLLBACK'\)/);
  });

  it('rejects Production refs, unpinned routes, placeholders, and unsafe TLS settings', () => {
    expect(() => runStaticPreflight(validStagingEnvironment({
      SUPABASE_URL: 'https://scvlesqzxkpijukxzfof.supabase.co',
    }))).toThrow(/Production project reference/);
    expect(() => runStaticPreflight(validStagingEnvironment({
      DATABASE_URL: 'postgresql://postgres.hyrywxocvjnbdzwojfds:secret@db.scvlesqzxkpijukxzfof.supabase.co:5432/postgres?sslmode=verify-full',
    }))).toThrow(/Production project reference/);
    expect(() => runStaticPreflight(validStagingEnvironment({
      STAGING_POOLER_HOST: 'aws-0-eu-north-1.pooler.supabase.com',
    }))).toThrow(/pinned Staging pooler host/);
    expect(() => runStaticPreflight(validStagingEnvironment({
      DATABASE_URL: 'postgresql://user:password@localhost/postgres',
    }))).toThrow(/real Staging password, not a placeholder/);
    expect(() => runStaticPreflight(validStagingEnvironment({
      DATABASE_URL: `postgresql://postgres.${STAGING_PROJECT_REF}:REPLACE_WITH_PASSWORD@aws-1-eu-north-1.pooler.supabase.com:5432/postgres?sslmode=verify-full`,
    }))).toThrow(/placeholder/);
    expect(() => runStaticPreflight(validStagingEnvironment({
      DATABASE_URL: validStagingEnvironment().DATABASE_URL.replace('sslmode=verify-full', 'sslmode=require'),
    }))).toThrow(/sslmode=verify-full/);
    expect(() => runStaticPreflight(validStagingEnvironment({
      POSTGRES_URL: 'postgresql://not-accepted',
    }))).toThrow(/POSTGRES_URL is not accepted/);
    expect(() => runStaticPreflight(validStagingEnvironment({
      STAGING_CA_SHA256: '0'.repeat(64),
    }))).toThrow(/does not match STAGING_CA_SHA256/);
  });

  it('requires a verified database identity, Staging marker, and PostgreSQL baseline', () => {
    const identity = {
      database_name: 'postgres',
      current_user: 'postgres',
      server_version_num: '170000',
      public_schema_exists: true,
      auth_schema_exists: true,
      auth_uid_exists: true,
      uuid_generator_exists: true,
      uuid_ossp_available: true,
      anon_role_exists: true,
      authenticated_role_exists: true,
      service_role_exists: true,
    };
    expect(() => validateDatabaseIdentity(identity)).not.toThrow();
    expect(() => validateDatabaseIdentity({ ...identity, current_user: 'authenticated' })).toThrow(/administrator role/);
    expect(() => validateDatabaseIdentity({ ...identity, server_version_num: '140000' })).toThrow(/PostgreSQL 15/);
    expect(() => validateDatabaseIdentity({ ...identity, auth_uid_exists: false })).toThrow(/missing required Supabase/);

    const marker = {
      environment: 'staging',
      project_ref: STAGING_PROJECT_REF,
      table_owner: 'postgres',
      anon_can_write: false,
      authenticated_can_write: false,
      service_role_can_write: false,
    };
    expect(() => validateIdentityMarker([marker])).not.toThrow();
    expect(() => validateIdentityMarker([{ ...marker, project_ref: 'production-ref' }])).toThrow(/identity marker/);
    expect(() => validateIdentityMarker([{ ...marker, service_role_can_write: true }])).toThrow(/must not be able to modify/);
    expect(() => validateIdentityMarker([])).toThrow(/single independently provisioned/);
  });

  it('uses a protected, ordered migration ledger and refuses untracked schemas', () => {
    const migrations = readMigrations();
    expect(migrations).toHaveLength(9);
    expect(validateMigrationHistory([], migrations)).toHaveLength(9);

    const appliedRows = migrations.slice(0, 3).map((migration: {
      ordinal: number;
      name: string;
      checksum: string;
    }) => ({
      ordinal: migration.ordinal,
      migration_name: migration.name,
      checksum: migration.checksum,
      project_ref: STAGING_PROJECT_REF,
    }));
    expect(validateMigrationHistory(appliedRows, migrations)).toHaveLength(6);
    expect(() => validateMigrationHistory([
      { ...appliedRows[0], checksum: '0'.repeat(64) },
    ], migrations)).toThrow(/checksum/);
    expect(() => validateSchemaPreflight({
      migrationLedgerExists: false,
      existingApplicationObjects: ['profiles'],
      appliedCount: 0,
      migrations,
    })).toThrow(/Untracked ChessArena schema objects/);
    expect(() => validateSchemaPreflight({
      migrationLedgerExists: true,
      existingApplicationObjects: ['profiles', 'games', 'puzzles'],
      appliedCount: 3,
      migrations,
    })).not.toThrow();
  });

  it('rolls back the complete batch when a migration fails', async () => {
    const migrationError = new Error('simulated migration failure');
    const calls: string[] = [];
    const client = {
      query: jest.fn(async (sql: string) => {
        calls.push(sql);
        if (sql === 'SELECT simulated failure') throw migrationError;
        return { rows: [] };
      }),
    };

    await expect(applyPendingMigrations(client, [{
      ordinal: 1,
      name: 'schema.sql',
      checksum: 'a'.repeat(64),
      sql: 'SELECT simulated failure',
    }])).rejects.toBe(migrationError);
    expect(calls[0]).toBe('BEGIN');
    expect(calls).toContain('ROLLBACK');
    expect(calls).not.toContain('COMMIT');
  });

  it('runs static preflight without a database connection and requires apply opt-in', async () => {
    const result = runStaticPreflight(validStagingEnvironment());
    expect(result.projectRef).toBe(STAGING_PROJECT_REF);
    expect(result.connection.password).toBe('test-only-not-a-real-credential');
    expect(formatPreflightSummary(result)).not.toContain('test-only-not-a-real-credential');
    expect(hashCaFile(testCaPath)).toBe(testCaSha256);
    await expect(runMigrations(validStagingEnvironment())).rejects.toThrow(/ALLOW_STAGING_MIGRATE=1/);
  });

  it('prints a non-secret checklist for missing static preflight inputs', () => {
    const checks = collectStaticPreflightChecks({});
    const report = formatPreflightSummary({ checks, passed: false });

    expect(report).toMatch(/\[FAIL\] SUPABASE_URL/);
    expect(report).toMatch(/\[FAIL\] NEXT_PUBLIC_SUPABASE_URL/);
    expect(report).toMatch(/\[FAIL\] Staging pooler host/);
    expect(report).toMatch(/\[FAIL\] Project-scoped database user/);
    expect(report).toMatch(/\[FAIL\] sslmode=verify-full/);
    expect(report).toMatch(/\[FAIL\] CA file path/);
    expect(report).toMatch(/\[FAIL\] CA SHA-256 pin/);
    expect(report).toMatch(/\[FAIL\] Production deny list/);
    expect(report).toMatch(/ALLOW_STAGING_MIGRATE — Not required for static preflight/);
  });

  it('uses the safe dependency order with one game-action definition', () => {
    const packageJson = JSON.parse(readSql('package.json'));
    expect(packageJson.scripts['db:preflight:staging']).toBe('node scripts/migrate-staging.js --preflight');
    expect(packageJson.scripts['db:migrate:staging']).toBe('node scripts/migrate-staging.js --apply');
    expect(packageJson.scripts['db:migrate']).toBe('node scripts/migrate-staging.js --apply');
    expect(MIGRATION_FILES).toEqual([
      '../sql/schema.sql',
      '../sql/fix_matchmaking_and_seed_puzzles.sql',
      '../sql/player_intelligence.sql',
      '../sql/verified_puzzles_seed.sql',
      '../sql/puzzle_security_and_progress.sql',
      '../sql/puzzle_public_catalog_view.sql',
      '../sql/game_invitations.sql',
      '../sql/shareable_game_challenges.sql',
      '../sql/game_read_access.sql',
    ]);

    const combinedSql = MIGRATION_FILES
      .map((file: string) => fs.readFileSync(path.join(repositoryRoot, 'scripts', file), 'utf8'))
      .join('\n');
    expect(combinedSql.match(/CREATE OR REPLACE FUNCTION public\.apply_online_game_action\s*\(/g)).toHaveLength(1);
    expect(combinedSql).not.toMatch(/^\s*(?:BEGIN|COMMIT);/im);
    expect(combinedSql).not.toMatch(/GRANT SELECT ON (?:TABLE )?public\.puzzles TO (?:PUBLIC|anon|authenticated)/i);
    expect(readSql('sql/schema.sql')).not.toMatch(/CREATE OR REPLACE FUNCTION public\.apply_online_game_action\s*\(/);
    expect(readSql('sql/fix_matchmaking_and_seed_puzzles.sql'))
      .not.toMatch(/CREATE OR REPLACE FUNCTION public\.apply_online_game_action\s*\(/);
    expect(readSql('scripts/migrate.js')).toMatch(/main\(\)/);
    const standaloneMigration = readSql('scripts/migrate-puzzle-public-catalog-staging.js');
    expect(standaloneMigration).toMatch(/standalone migration path is disabled/i);
    expect(standaloneMigration).not.toMatch(/main\(\)\.catch/);
    const readOnlyChecker = readSql('scripts/check-staging-identity.js');
    expect(readOnlyChecker).toMatch(/runReadOnlyDatabaseCheck/);
    expect(readOnlyChecker).not.toMatch(/runMigrations|--apply/);
    expect(readSql('scripts/migrate-staging.js')).toMatch(/BEGIN READ ONLY/);
  });

  it('grants only required authenticated game columns behind participant-only RLS', () => {
    const sql = readSql('sql/game_read_access.sql');
    const grants = sql.match(/^\s*GRANT\b[\s\S]*?;/gim) ?? [];
    const grant = grants[0]?.match(
      /GRANT\s+SELECT\s*\(([\s\S]*?)\)\s+ON\s+TABLE\s+public\.games\s+TO\s+authenticated/i,
    );

    expect(sql).toMatch(/relrowsecurity/);
    expect(sql).toMatch(/cmd IN \('SELECT', 'ALL'\)/);
    expect(sql).toMatch(/roles && ARRAY\['public'::name, 'authenticated'::name\]/);
    expect(sql).toMatch(/participant_policy IS DISTINCT FROM 'auth\.uid=white_player_idorauth\.uid=black_player_id'/);
    expect(sql).toMatch(/has_column_privilege\(\s*'anon'/);
    expect(sql).toMatch(/has_table_privilege\('authenticated', 'public\.games', 'SELECT'\)/);
    expect(grants).toHaveLength(1);
    expect(grant).not.toBeNull();
    expect(grant?.[1].split(',').map((column: string) => column.trim())).toEqual([
      'id',
      'white_player_id',
      'black_player_id',
      'white_rating',
      'black_rating',
      'white_rating_change',
      'black_rating_change',
      'time_control',
      'status',
      'result',
      'moves',
      'fen',
      'started_at',
      'ended_at',
      'updated_at',
      'pgn',
    ]);
  });

  it('keeps canonical invitation SQL serialized, private, retry-safe, and realtime-enabled', () => {
    const sql = readSql('sql/game_invitations.sql');
    const legacyRepairSql = readSql('sql/fix_game_invitations.sql');
    const sendBody = readFunctionBody(sql, 'send_game_invitation');
    const respondBody = readFunctionBody(sql, 'respond_game_invitation');

    expect(MIGRATION_FILES).not.toContain('../sql/fix_game_invitations.sql');
    expect(legacyRepairSql).toBe(sql);
    expect(sql).toMatch(/CREATE INDEX IF NOT EXISTS idx_game_invitations_receiver_pending/);
    expect(sql).toMatch(/CREATE INDEX IF NOT EXISTS idx_game_invitations_sender_pending/);
    expect(sql).toMatch(/ALTER TABLE game_invitations ENABLE ROW LEVEL SECURITY/);
    expect(sql).toMatch(/CREATE POLICY "Involved users read game invitations"[\s\S]*?auth\.uid\(\) = sender_id OR auth\.uid\(\) = receiver_id/);
    expect(sql).toMatch(/REVOKE ALL ON game_invitations FROM PUBLIC, anon, authenticated/);
    expect(sql).toMatch(/GRANT SELECT \(id, sender_id, receiver_id,[\s\S]*?ON game_invitations TO authenticated/);
    expect(sql).toMatch(/ALTER PUBLICATION supabase_realtime ADD TABLE public\.game_invitations/);
    expect(sql).toMatch(/ALTER PUBLICATION supabase_realtime ADD TABLE public\.games/);

    expect(sendBody).toMatch(/pg_advisory_xact_lock\(hashtext\([\s\S]*?'chessarena-invitation:'/);
    expect(sendBody).toMatch(/expires_at <= NOW\(\)/);
    expect(sendBody).toMatch(/existing_pending_id IS NOT NULL/);
    expect(respondBody).toMatch(/FROM public\.game_invitations[\s\S]*?FOR UPDATE/);
    expect(respondBody).toMatch(/invitation\.status = 'accepted'[\s\S]*?p_action = 'accept'[\s\S]*?invitation\.game_id IS NOT NULL[\s\S]*?RETURN jsonb_build_object\('status', 'accepted', 'gameId', invitation\.game_id\)/);
    expect(respondBody).toMatch(/pg_advisory_xact_lock\(hashtext\('chessarena-matchmaking'\)\)/);
    expect(respondBody).toMatch(/One or both players already have an active game/);
    expect(respondBody).toMatch(/DELETE FROM public\.matchmaking_queue[\s\S]*?user_id IN \(invitation\.sender_id, invitation\.receiver_id\)/);
    expect(respondBody).toMatch(/SET status = 'accepted',\s+game_id = new_game_id/);
    expect(respondBody).toMatch(/'gameId', new_game_id/);
  });

  it('restricts game actions to the trusted server and keeps Elo/history updates together', () => {
    const sql = readSql('sql/player_intelligence.sql');

    expect(sql).toMatch(/auth\.role\(\) IS DISTINCT FROM 'service_role'/);
    expect(sql).toMatch(/p_game_id IS NULL OR p_actor_id IS NULL OR p_expected_fen IS NULL/);
    expect(sql).toMatch(/GRANT EXECUTE ON FUNCTION public\.apply_online_game_action[\s\S]*?TO service_role;/);
    expect(sql).not.toMatch(/GRANT EXECUTE ON FUNCTION public\.apply_online_game_action[\s\S]*?TO authenticated;/);
    expect(sql).toMatch(/COALESCE\(selected_game\.rated, TRUE\) = FALSE/);
    expect(sql).toMatch(/white_profile_rating \+ CASE selected_game\.result[\s\S]*?WHEN 'white_wins' THEN 8[\s\S]*?WHEN 'black_wins' THEN -8/);
    expect(sql).toMatch(/white_format_rating \+ CASE selected_game\.result[\s\S]*?WHEN 'white_wins' THEN 8[\s\S]*?WHEN 'black_wins' THEN -8/);
    expect(sql).not.toMatch(/white_(?:profile|format)_k|black_(?:profile|format)_k/);
    expect(sql).toMatch(/INSERT INTO public\.rating_history[\s\S]*?white_format_change[\s\S]*?black_format_change/);
    expect(sql).toMatch(/UPDATE public\.player_ratings[\s\S]*?white_format_change/);
    expect(sql).toMatch(/GREATEST\(\s*0,\s*white_profile_rating\s+\+/);
    expect(sql).toMatch(/GREATEST\(\s*0,\s*black_profile_rating\s+\+/);
    expect(sql).toMatch(/GREATEST\(0,\s*COALESCE\(rating,\s*200\)\s+\+ white_profile_change\)/);
    expect(sql).toMatch(/GREATEST\(0,\s*COALESCE\(rating,\s*200\)\s+\+ black_profile_change\)/);
  });

  it('protects all player intelligence tables with explicit RLS and role grants', () => {
    const sql = readSql('sql/player_intelligence.sql');
    const tables = [
      'player_ratings',
      'rating_history',
      'achievements',
      'player_achievements',
      'opening_statistics',
    ];

    for (const table of tables) {
      expect(sql).toMatch(new RegExp(`ALTER TABLE public\\.${table} ENABLE ROW LEVEL SECURITY;`));
    }
    expect(sql).toMatch(/GRANT SELECT ON public\.player_ratings, public\.achievements TO anon, authenticated;/);
    expect(sql).toMatch(/GRANT SELECT ON public\.rating_history, public\.player_achievements, public\.opening_statistics\s+TO authenticated;/);
    expect(sql).toMatch(/GRANT SELECT, INSERT, UPDATE, DELETE ON public\.player_ratings, public\.rating_history/);
    expect(sql).toMatch(/CREATE POLICY "Users read own rating history"[\s\S]*?auth\.uid\(\) = profile_id/);
    expect(sql).toMatch(/CREATE POLICY "Users read own achievements"[\s\S]*?auth\.uid\(\) = profile_id/);
    expect(readSql('sql/schema.sql')).toMatch(/REVOKE CREATE ON SCHEMA public FROM PUBLIC, anon, authenticated;/);
  });

  it('seeds exactly 100 unique verified catalog identities without replacing IDs or unrelated rows', () => {
    const seed = readSql('sql/verified_puzzles_seed.sql');
    const insertValues = seed.match(/INSERT INTO public\.puzzles[\s\S]*?\nVALUES\n([\s\S]*?)\nON CONFLICT/)[1];
    const ids = [...insertValues.matchAll(/^[ \t]*\([ \t]*\r?\n[ \t]*'([0-9a-f-]{36})',/gm)].map((match) => match[1]);
    const sourceIds = [...insertValues.matchAll(/'lichess-puzzle-database',\s*'([^']+)'/g)].map((match) => match[1]);

    expect(ids).toHaveLength(100);
    expect(new Set(ids).size).toBe(100);
    expect(sourceIds).toHaveLength(100);
    expect(new Set(sourceIds).size).toBe(100);
    expect(insertValues.match(/^[ \t]*TRUE,[ \t]*\r?\n[ \t]*TRUE,/gm)).toHaveLength(100);
    expect(insertValues.match(/'verified_lichess_100_v1'/g)).toHaveLength(100);
    expect(seed).not.toMatch(/UPDATE\s+public\.puzzles/i);
    expect(seed).toMatch(/ON CONFLICT \(source, source_id\) DO NOTHING;/);
    expect(seed).toMatch(/IF active_verified_count <> 100 THEN/);
    expect(seed).toMatch(/WHERE managed_catalog_id = 'verified_lichess_100_v1'[\s\S]*?is_active = TRUE[\s\S]*?is_verified = TRUE/);
    expect(seed).not.toMatch(/id = EXCLUDED\.id/);
    expect(seed).not.toMatch(/DELETE FROM public\.puzzles/i);
    expect(seed).not.toMatch(/GRANT SELECT ON public\.puzzles TO anon, authenticated;/);
    expect(seed).not.toMatch(/GRANT SELECT ON TABLE public\.puzzles TO anon, authenticated;/);
    const generator = readSql('scripts/puzzle-pipeline.mjs');
    expect(generator).toMatch(/puzzles\.length !== expectedCount/);
    expect(generator).toMatch(/IF active_verified_count <> \$\{expectedCount\} THEN/);
    expect(generator).toMatch(/ON CONFLICT \(source, source_id\) DO NOTHING;/);
    expect(generator).not.toMatch(/UPDATE public\.puzzles|DO UPDATE SET/);
    expect(generator).toMatch(/seed inserts only missing records/);
    expect(generator).not.toMatch(/deactivates stale rows|upserts exactly 100/);
  });

  it('uses the 200 starting rating for new and backfilled profiles', () => {
    const schema = readSql('sql/schema.sql');
    const repair = readSql('sql/fix_matchmaking_and_seed_puzzles.sql');

    expect(schema).toMatch(/INSERT INTO public\.profiles[\s\S]*?COALESCE\(candidate\.full_name, 'Chess Player'\),\s*200,/);
    expect(repair).toMatch(/INSERT INTO public\.profiles[\s\S]*?COALESCE\(candidate\.full_name, 'Chess Player'\),\s*200,/);
    expect(schema).toMatch(/COALESCE\(NEW\.raw_user_meta_data->>'full_name', 'Chess Player'\),\s*200,/);
  });

  it('uses a column-safe public puzzle view and keeps sensitive puzzle data private', () => {
    const viewPatch = readSql('sql/puzzle_public_catalog_view.sql');
    const puzzlePage = readSql('src/app/puzzles/page.tsx');
    const viewProjection = viewPatch.match(
      /CREATE VIEW public\.public_puzzle_catalog[\s\S]*?\bAS\s+SELECT([\s\S]*?)\bFROM public\.puzzles/i
    )?.[1];
    const projectedColumns = viewProjection?.split(',').map((column: string) => column.trim().toLowerCase());
    const baseColumnGrant = viewPatch.match(
      /GRANT SELECT\s*\(([\s\S]*?)\)\s*ON TABLE public\.puzzles TO anon, authenticated;/i
    )?.[1];
    const grantedBaseColumns = baseColumnGrant?.split(',').map((column: string) => column.trim().toLowerCase());
    const viewGrant = viewPatch.match(
      /GRANT SELECT ON TABLE public\.public_puzzle_catalog TO anon, authenticated;/i
    );

    expect(projectedColumns).toEqual([
      'id',
      'fen',
      'rating',
      'category',
      'difficulty',
      'themes',
      'source_url',
      'attribution',
      'source_license',
    ]);
    expect(grantedBaseColumns).toEqual([
      'id',
      'fen',
      'rating',
      'category',
      'difficulty',
      'themes',
      'source_url',
      'attribution',
      'source_license',
      'is_active',
      'is_verified',
    ]);
    expect(viewGrant).toBeTruthy();
    expect(viewPatch).toMatch(/security_barrier = true, security_invoker = true/);
    expect(viewPatch).not.toMatch(/^\s*(?:BEGIN|COMMIT);/im);
    expect(viewPatch).toMatch(/ALTER TABLE public\.puzzles ENABLE ROW LEVEL SECURITY;/);
    expect(viewPatch).toMatch(/AS RESTRICTIVE[\s\S]*USING \(is_active IS TRUE AND is_verified IS TRUE\)/);
    expect(viewPatch).toMatch(/WHERE is_active = TRUE\s+AND is_verified = TRUE/);
    expect(viewPatch).toMatch(/REVOKE SELECT ON TABLE public\.puzzles FROM PUBLIC, anon, authenticated;/);
    expect(viewPatch).toMatch(/solution_moves,[\s\S]*explanation,[\s\S]*engine_verification[\s\S]*FROM PUBLIC, anon, authenticated/);
    expect(viewPatch).not.toMatch(/GRANT SELECT ON TABLE public\.puzzles TO (PUBLIC|anon|authenticated)/);
    expect(viewPatch).not.toMatch(/\b(?:INSERT INTO|UPDATE public\.puzzles|DELETE FROM|TRUNCATE)\b/i);
    expect(viewPatch).not.toMatch(/[0-9a-f]{8}-[0-9a-f-]{27}/i);
    expect(puzzlePage).toMatch(/\.from\('public_puzzle_catalog'\)/);
    expect(puzzlePage).not.toMatch(/\.from\('puzzles'\)/);
    expect(puzzlePage).toMatch(/\.select\('id, fen, rating, category, difficulty, themes, source_url, attribution, source_license'\)/);
    expect(puzzlePage).not.toMatch(/\.eq\('is_(?:active|verified)'/);

    for (const sqlFile of ['sql/verified_puzzles_seed.sql', 'sql/puzzle_security_and_progress.sql']) {
      expect(readSql(sqlFile)).not.toMatch(/GRANT SELECT ON (?:TABLE )?public\.puzzles TO (?:PUBLIC|anon|authenticated)/i);
      expect(readSql(sqlFile)).toMatch(/REVOKE SELECT \(solution_moves, explanation, engine_verification\)/);
    }
    expect(readSql('scripts/puzzle-pipeline.mjs')).toMatch(
      /REVOKE SELECT \(solution_moves, explanation, engine_verification\)/
    );
    expect(readSql('docs/deployment/puzzle-access-proposed-patch.md'))
      .not.toMatch(/GRANT SELECT ON TABLE public\.puzzles TO anon, authenticated/i);
    expect(readSql('docs/deployment/puzzle-access-proposed-patch.md'))
      .toMatch(/superseded|do not apply/i);
    expect(readSql('sql/schema.sql')).toMatch(/CREATE POLICY "Puzzles public" ON puzzles FOR SELECT USING \(true\)/);
  });

  it('retains the independent puzzle rating baseline and deltas', () => {
    const sql = readSql('sql/puzzle_security_and_progress.sql');
    expect(sql).toMatch(/rating INTEGER NOT NULL DEFAULT 100/);
    expect(sql).toMatch(/next_status = 'solved' THEN current_rating \+ 8/);
    expect(sql).toMatch(/GREATEST\(0, current_rating - 8\)/);
  });

  it('snapshots both matchmaking ratings from the profiles in the game insert', () => {
    const body = readFunctionBody(readSql('sql/schema.sql'), 'join_matchmaking');

    expect(body).toMatch(
      /SELECT opponent_id,\s*requesting_user,\s*COALESCE\(white\.rating,\s*200\),\s*COALESCE\(black\.rating,\s*200\),\s*p_time_control/
    );
    expect(body).toMatch(/FROM public\.profiles AS white\s+JOIN public\.profiles AS black ON black\.id = requesting_user\s+WHERE white\.id = opponent_id/);
  });

  it('guards both matchmaking participants and excludes active opponents under the shared lock', () => {
    const body = readFunctionBody(readSql('sql/schema.sql'), 'join_matchmaking');
    const lockIndex = body.indexOf("PERFORM pg_advisory_xact_lock(hashtext('chessarena-matchmaking'))");
    const requesterGuardIndex = body.indexOf('active_game.white_player_id = requesting_user');
    const queueDeleteIndex = body.indexOf('DELETE FROM public.matchmaking_queue');
    const opponentSelectionIndex = body.indexOf('SELECT queue_entry.user_id INTO opponent_id');
    const gameInsertIndex = body.indexOf('INSERT INTO public.games');
    const selectedPlayerGuardIndex = body.lastIndexOf('IF EXISTS');

    expect(lockIndex).toBeGreaterThanOrEqual(0);
    expect(lockIndex).toBeLessThan(requesterGuardIndex);
    expect(requesterGuardIndex).toBeLessThan(queueDeleteIndex);
    expect(queueDeleteIndex).toBeLessThan(opponentSelectionIndex);
    expect(opponentSelectionIndex).toBeLessThan(gameInsertIndex);
    expect(body).toMatch(/active_game\.status = 'in_progress'[\s\S]*?active_game\.result = 'in_progress'[\s\S]*?active_game\.white_player_id = requesting_user[\s\S]*?active_game\.black_player_id = requesting_user/);
    expect(body).toMatch(/AND NOT EXISTS \([\s\S]*?active_game\.white_player_id = queue_entry\.user_id[\s\S]*?active_game\.black_player_id = queue_entry\.user_id/);
    expect(body.slice(selectedPlayerGuardIndex, gameInsertIndex)).toMatch(
      /active_game\.white_player_id IN \(requesting_user, opponent_id\)[\s\S]*?active_game\.black_player_id IN \(requesting_user, opponent_id\)/
    );
  });

  it('guards challenge acceptance before game creation and clears both players queued entries', () => {
    const body = readFunctionBody(
      readSql('sql/shareable_game_challenges.sql'),
      'accept_shareable_game_challenge',
    );
    const lockIndex = body.indexOf("PERFORM pg_advisory_xact_lock(hashtext('chessarena-matchmaking'))");
    const guardIndex = body.indexOf('IF EXISTS', lockIndex);
    const gameInsertIndex = body.indexOf('INSERT INTO public.games');
    const queueDeleteIndex = body.indexOf('DELETE FROM public.matchmaking_queue');

    expect(lockIndex).toBeGreaterThanOrEqual(0);
    expect(lockIndex).toBeLessThan(guardIndex);
    expect(guardIndex).toBeLessThan(gameInsertIndex);
    expect(gameInsertIndex).toBeLessThan(queueDeleteIndex);
    expect(body.slice(guardIndex, gameInsertIndex)).toMatch(
      /white_player_id IN \(challenge\.creator_id, requesting_user\)[\s\S]*?black_player_id IN \(challenge\.creator_id, requesting_user\)/
    );
    expect(body.slice(guardIndex, gameInsertIndex)).toMatch(/RAISE EXCEPTION 'One or both players already have an active game'[\s\S]*?ERRCODE = 'P0001'/);
    expect(body).toMatch(/DELETE FROM public\.matchmaking_queue\s+WHERE user_id IN \(challenge\.creator_id, requesting_user\)\s+AND status = 'queued'/);
  });

  it('serializes concurrent game creation paths with the same transaction lock', () => {
    const gameCreationFunctions = [
      ['sql/schema.sql', 'join_matchmaking'],
      ['sql/game_invitations.sql', 'respond_game_invitation'],
      ['sql/shareable_game_challenges.sql', 'accept_shareable_game_challenge'],
    ] as const;
    const lockCall = "PERFORM pg_advisory_xact_lock(hashtext('chessarena-matchmaking'))";

    for (const [file, functionName] of gameCreationFunctions) {
      const body = readFunctionBody(readSql(file), functionName);
      const lockIndex = body.indexOf(lockCall);
      const gameInsertIndex = body.indexOf('INSERT INTO public.games', lockIndex);

      expect(lockIndex).toBeGreaterThanOrEqual(0);
      expect(body.indexOf('IF EXISTS', lockIndex)).toBeGreaterThan(lockIndex);
      expect(gameInsertIndex).toBeGreaterThan(lockIndex);
    }
  });
});

export {};
