/** @jest-environment node */

/* eslint-disable @typescript-eslint/no-require-imports */
export {};

const {
  CATALOG_QUERIES,
  STAGING_PROJECT_REF,
  STAGING_ROLE,
  STAGING_USER,
  assertNoApplicationDataRead,
  createTlsOptions,
  parsePasswordPayload,
  readAuditorConfig,
  readVerifiedCa,
  runAudit,
  validateDatabaseIdentity,
} = require('../scripts/staging-auditor');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const tls = require('node:tls');
const { Client } = require('pg');
const { Readable } = require('node:stream');

const TEST_CA_CERTIFICATE = [
  '-----BEGIN CERTIFICATE-----',
  'ZmFrZS1jZXJ0aWZpY2F0ZQ==',
  '-----END CERTIFICATE-----',
].join('\n');

async function withAuditRuntime(run: () => Promise<void>) {
  const localAppData = fs.mkdtempSync(path.join(os.tmpdir(), 'chessarena-auditor-test-'));
  const configDirectory = path.join(localAppData, 'ChessArena', 'auditor');
  const certificateDirectory = path.join(localAppData, 'ChessArena', 'certs');
  const configPath = path.join(configDirectory, 'staging-auditor.config.json');
  const caPath = path.join(certificateDirectory, 'supabase-root.crt');
  const caBytes = Buffer.from(TEST_CA_CERTIFICATE, 'ascii');
  const oldLocalAppData = process.env.LOCALAPPDATA;
  const stdinDescriptor = Object.getOwnPropertyDescriptor(process, 'stdin');
  const certificateDescriptor = Object.getOwnPropertyDescriptor(crypto, 'X509Certificate');

  fs.mkdirSync(configDirectory, { recursive: true });
  fs.mkdirSync(certificateDirectory, { recursive: true });
  fs.writeFileSync(caPath, caBytes);
  fs.writeFileSync(configPath, JSON.stringify({
    poolerHost: 'aws-1-eu-north-1.pooler.supabase.com',
    caSha256: crypto.createHash('sha256').update(caBytes).digest('hex'),
  }));
  process.env.LOCALAPPDATA = localAppData;
  Object.defineProperty(process, 'stdin', {
    configurable: true,
    enumerable: true,
    value: Readable.from([Buffer.from(JSON.stringify({ password: 'unit-test-password' }))]),
  });
  Object.defineProperty(crypto, 'X509Certificate', {
    configurable: true,
    writable: true,
    value: class {
      constructor() {
        return {
          ca: true,
          validFrom: 'Jan  1 00:00:00 2020 GMT',
          validTo: 'Jan  1 00:00:00 2035 GMT',
        };
      }
    },
  });

  try {
    await run();
  } finally {
    if (oldLocalAppData === undefined) delete process.env.LOCALAPPDATA;
    else process.env.LOCALAPPDATA = oldLocalAppData;
    if (stdinDescriptor) Object.defineProperty(process, 'stdin', stdinDescriptor);
    if (certificateDescriptor) Object.defineProperty(crypto, 'X509Certificate', certificateDescriptor);
    fs.rmSync(localAppData, { recursive: true, force: true });
  }
}

describe('Staging auditor safety', () => {
  const validConfig = {
    poolerHost: 'aws-1-eu-north-1.pooler.supabase.com',
    caSha256: 'a'.repeat(64),
  };
  it('pins the project-scoped custom-role username and requires an exact pooler host config', () => {
    expect(STAGING_PROJECT_REF).toBe('hyrywxocvjnbdzwojfds');
    expect(STAGING_ROLE).toBe('chessarena_preflight_ro');
    expect(STAGING_USER).toBe('chessarena_preflight_ro.hyrywxocvjnbdzwojfds');

    const config = readAuditorConfig({
      localAppData: 'C:\\Users\\audit\\AppData\\Local',
      readFile: () => Buffer.from(JSON.stringify(validConfig)),
    });
    expect(config).toMatchObject({
      host: validConfig.poolerHost,
      port: 5432,
      database: 'postgres',
      user: STAGING_USER,
      caSha256: validConfig.caSha256,
    });
    expect(() => readAuditorConfig({
      localAppData: 'C:\\Users\\audit\\AppData\\Local',
      readFile: () => Buffer.from(JSON.stringify({ ...validConfig, poolerHost: 'db.production.supabase.co' })),
    })).toThrow(/exact shared-pooler hostname/);
    const wrongValidPoolerHost = validConfig.poolerHost.replace('aws-1-', 'aws-2-');
    expect(wrongValidPoolerHost).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*\.pooler\.supabase\.com$/);
    expect(() => readAuditorConfig({
      localAppData: 'C:\\Users\\audit\\AppData\\Local',
      readFile: () => Buffer.from(JSON.stringify({ ...validConfig, poolerHost: wrongValidPoolerHost })),
    })).toThrow(/verified Staging Dashboard Connect hostname/);
    expect(() => readAuditorConfig({
      localAppData: 'C:\\Users\\audit\\AppData\\Local',
      readFile: () => Buffer.from(JSON.stringify({ ...validConfig, extra: 'unexpected' })),
    })).toThrow(/only poolerHost and caSha256/);
  });

  it('rejects missing CA pins and invalid identity/version results', () => {
    expect(() => readAuditorConfig({
      localAppData: 'C:\\Users\\audit\\AppData\\Local',
      readFile: () => Buffer.from(JSON.stringify({ poolerHost: validConfig.poolerHost, caSha256: '' })),
    })).toThrow(/reviewed SHA-256 pin/);
    expect(() => validateDatabaseIdentity({
      database_name: 'other',
      current_user: STAGING_ROLE,
      server_version_num: '170000',
    })).toThrow(/database identity/);
    expect(() => validateDatabaseIdentity({
      database_name: 'postgres',
      current_user: 'postgres',
      server_version_num: '170000',
    })).toThrow(/Staging auditor role/);
    expect(() => validateDatabaseIdentity({
      database_name: 'postgres',
      current_user: STAGING_ROLE,
      server_version_num: '140000',
    })).toThrow(/PostgreSQL 15 or newer/);

    const caBytes = Buffer.from(TEST_CA_CERTIFICATE, 'ascii');
    const caSha256 = crypto.createHash('sha256').update(caBytes).digest('hex');
    const certificateDescriptor = Object.getOwnPropertyDescriptor(crypto, 'X509Certificate');
    Object.defineProperty(crypto, 'X509Certificate', {
      configurable: true,
      writable: true,
      value: class {
        constructor() {
          return {
            ca: true,
            validFrom: 'Jan  1 00:00:00 2020 GMT',
            validTo: 'Jan  1 00:00:00 2035 GMT',
          };
        }
      },
    });
    try {
      expect(readVerifiedCa({
        caPath: 'unused-in-test',
        caSha256,
      }, () => caBytes)).toBe(TEST_CA_CERTIFICATE);
      expect(() => readVerifiedCa({
        caPath: 'unused-in-test',
        caSha256: 'a'.repeat(64),
      }, () => caBytes)).toThrow(/SHA-256 pin does not match/);
    } finally {
      if (certificateDescriptor) Object.defineProperty(crypto, 'X509Certificate', certificateDescriptor);
    }

    expect(() => readVerifiedCa({
      caPath: 'unused-in-test',
      caSha256: 'a'.repeat(64),
    }, () => Buffer.from('not a certificate'))).toThrow(/SHA-256 pin does not match/);
  });

  it('uses hostname-verified TLS and only fixed catalog SELECT statements', () => {
    const tlsOptions = createTlsOptions({ host: validConfig.poolerHost }, 'pem');
    expect(tlsOptions).toMatchObject({
      ca: 'pem',
      rejectUnauthorized: true,
      servername: validConfig.poolerHost,
    });
    expect(tlsOptions.checkServerIdentity).toBe(tls.checkServerIdentity);
    expect(CATALOG_QUERIES.length).toBeGreaterThan(0);
    for (const query of CATALOG_QUERIES) {
      expect(query.sql.trim()).toMatch(/^SELECT\b/i);
    }
    expect(CATALOG_QUERIES.some((query: { sql: string }) => /pg_get_functiondef/.test(query.sql))).toBe(true);
    expect(CATALOG_QUERIES.some((query: { sql: string }) => /pg_policies/.test(query.sql))).toBe(true);

    const connectorSource = fs.readFileSync(
      path.resolve(__dirname, '..', 'scripts', 'staging-auditor.js'),
      'utf8',
    );
    expect(connectorSource).toMatch(/client\.query\(query\.sql\)/);
    expect(connectorSource).not.toMatch(/process\.argv|DATABASE_URL|STAGING_DATABASE_PASSWORD/);
    expect(connectorSource).not.toMatch(/migrate-staging|\.sql['"]/);
  });

  it('accepts only a bounded password JSON payload and aborts on effective application privileges', () => {
    expect(parsePasswordPayload(Buffer.from(JSON.stringify({ password: 'a"b\nc' })))).toBe('a"b\nc');
    expect(() => parsePasswordPayload(Buffer.from(JSON.stringify({ password: 'secret', sql: 'SELECT 1' })))).toThrow(/only a non-empty password/);
    expect(() => parsePasswordPayload(Buffer.alloc(16 * 1024 + 1, 0x61))).toThrow(/bounded password payload/);
    expect(() => assertNoApplicationDataRead({
      effective_application_table_select: [{ can_select: true }],
      effective_application_column_select: [],
      effective_function_execute: [],
    })).toThrow(/application-data or application-function privileges/);
    expect(() => assertNoApplicationDataRead({
      effective_application_table_select: [],
      effective_application_column_select: [],
      effective_function_execute: [],
    })).not.toThrow();

    const wrapper = fs.readFileSync(
      path.resolve(__dirname, '..', 'scripts', 'run-staging-auditor.ps1'),
      'utf8',
    );
    expect(wrapper).toMatch(/RedirectStandardInput\s*=\s*\$true/);
    expect(wrapper).toMatch(/EnvironmentVariables\.Clear\(\)/);
    expect(wrapper).toMatch(/Assert-CurrentUserOnlyAcl/);
    expect(wrapper).not.toMatch(/STAGING_DATABASE_PASSWORD|DATABASE_URL|Start-Process/);

    const storage = fs.readFileSync(
      path.resolve(__dirname, '..', 'scripts', 'store-staging-secret.ps1'),
      'utf8',
    );
    expect(storage).toMatch(/'auditor'\s*\{\s*'staging-auditor\.credential\.xml'\s*\}/);
    expect(storage).toMatch(/Join-Path \$env:LOCALAPPDATA 'ChessArena\\auditor'/);
    expect(storage).toMatch(/Join-Path \$auditorDirectory 'secrets'/);
    expect(storage).toMatch(/\[System\.IO\.File\]::Move\(\$storagePath, \$credentialPath\)/);
    expect(storage).toMatch(/The auditor credential cannot be overwritten/);
  });

  it('rejects effective column-level SELECT privileges', () => {
    expect(() => assertNoApplicationDataRead({
      effective_application_table_select: [],
      effective_application_column_select: [{ can_select: true }],
      effective_function_execute: [],
    })).toThrow(/application-data or application-function privileges/);
  });

  it('rejects effective application-function EXECUTE privileges', () => {
    expect(() => assertNoApplicationDataRead({
      effective_application_table_select: [],
      effective_application_column_select: [],
      effective_function_execute: [{ auditor_can_execute: true }],
    })).toThrow(/application-data or application-function privileges/);
  });

  it('stops cleanly when the database connection fails without issuing queries', async () => {
    const connectionError = new Error('simulated connection failure');

    await withAuditRuntime(async () => {
      const connect = jest.spyOn(Client.prototype, 'connect').mockRejectedValue(connectionError);
      const query = jest.spyOn(Client.prototype, 'query');
      const end = jest.spyOn(Client.prototype, 'end');
      try {
        await expect(runAudit()).rejects.toBe(connectionError);
        expect(connect).toHaveBeenCalledTimes(1);
        expect(query).not.toHaveBeenCalled();
        expect(end).not.toHaveBeenCalled();
      } finally {
        connect.mockRestore();
        query.mockRestore();
        end.mockRestore();
      }
    });
  });

  it('runs only a fixed read-only audit and ignores injected client/config dependencies', async () => {
    await withAuditRuntime(async () => {
      const connect = jest.spyOn(Client.prototype, 'connect').mockResolvedValue(undefined);
      const query = jest.spyOn(Client.prototype, 'query').mockImplementation(async (sql) => {
        if (String(sql).includes('current_database()')) {
          return {
            rows: [{
              database_name: 'postgres',
              current_user: STAGING_ROLE,
              server_version_num: '170000',
            }],
          } as never;
        }
        return { rows: [] } as never;
      });
      const end = jest.spyOn(Client.prototype, 'end').mockResolvedValue(undefined);
      const log = jest.spyOn(console, 'log').mockImplementation(() => {});
      const injectedGetConfig = jest.fn(() => ({ host: 'attacker.example' }));
      const injectedClientFactory = jest.fn();
      try {
        await runAudit({
          getConfig: injectedGetConfig,
          createClient: injectedClientFactory,
        });

        const statements = query.mock.calls.map(([sql]) => String(sql));
        expect(statements[0]).toBe('BEGIN READ ONLY');
        expect(statements).toContain('COMMIT');
        const catalogStatements = statements.filter((sql) =>
          CATALOG_QUERIES.some((catalogQuery: { sql: string }) => catalogQuery.sql === sql),
        );
        expect(catalogStatements).toHaveLength(CATALOG_QUERIES.length);
        expect(statements).not.toContain('attacker.example');
        expect(injectedGetConfig).not.toHaveBeenCalled();
        expect(injectedClientFactory).not.toHaveBeenCalled();
        expect(end).toHaveBeenCalledTimes(1);
        expect(log).toHaveBeenCalledTimes(1);
        expect(log.mock.calls[0][0]).not.toContain('unit-test-password');
      } finally {
        connect.mockRestore();
        query.mockRestore();
        end.mockRestore();
        log.mockRestore();
      }
    });
  });
});
