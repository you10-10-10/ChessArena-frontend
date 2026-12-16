const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { getStagingLock } = require('./staging.lock');

const PLACEHOLDER_PATTERN = /^(?:password|user|changeme|placeholder|example|sample|your(?:[-_ ].*)?|replace(?:[-_ ].*)?|<[^>]+>|\$\{[^}]+\})$/i;
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '0.0.0.0', '::1']);

function assertEnvironmentValue(value, name) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`${name} is required for Staging preflight.`);
  }
  if (value !== value.trim()) {
    throw new Error(`${name} must not contain surrounding whitespace.`);
  }
}

function rejectDeniedReference(value, label, lock) {
  const normalized = value.toLowerCase();
  if (lock.PRODUCTION_DENY_REFS.some((ref) => normalized.includes(ref.toLowerCase()))) {
    throw new Error(`${label} contains a denied Production project reference.`);
  }
}

function parseUrl(value, label) {
  try {
    return new URL(value);
  } catch {
    throw new Error(`${label} must be a valid URL; its value is not displayed.`);
  }
}

function validateSupabaseUrl(value, name, lock) {
  assertEnvironmentValue(value, name);
  rejectDeniedReference(value, name, lock);
  if (PLACEHOLDER_PATTERN.test(value.trim())) {
    throw new Error(`${name} must not contain a placeholder.`);
  }
  const parsed = parseUrl(value, name);
  if (
    parsed.protocol !== 'https:' ||
    parsed.origin !== lock.supabaseUrl ||
    (parsed.pathname !== '' && parsed.pathname !== '/') ||
    parsed.username !== '' ||
    parsed.password !== '' ||
    parsed.port !== '' ||
    parsed.search !== '' ||
    parsed.hash !== ''
  ) {
    throw new Error(`${name} must match the pinned Staging Supabase URL.`);
  }
}

function parseDatabaseUrl(value, env, lock) {
  assertEnvironmentValue(value, 'DATABASE_URL');
  rejectDeniedReference(value, 'DATABASE_URL', lock);
  const parsed = parseUrl(value, 'DATABASE_URL');
  if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
    throw new Error('DATABASE_URL must use the PostgreSQL URL scheme.');
  }
  if (parsed.hash) throw new Error('DATABASE_URL must not contain a URL fragment.');

  let user;
  let password;
  try {
    user = decodeURIComponent(parsed.username);
    password = decodeURIComponent(parsed.password);
  } catch {
    throw new Error('DATABASE_URL contains invalid URL encoding; its value is not displayed.');
  }

  if (!password || PLACEHOLDER_PATTERN.test(password)) {
    throw new Error('DATABASE_URL must contain a real Staging password, not a placeholder.');
  }
  if (
    parsed.hostname.toLowerCase() !== lock.poolerHost ||
    (parsed.hostname && LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase()))
  ) {
    throw new Error('DATABASE_URL host must match the pinned Staging pooler; localhost and template hosts are rejected.');
  }
  const port = parsed.port ? Number(parsed.port) : 5432;
  if (port !== lock.port) {
    throw new Error('DATABASE_URL port must match the pinned Staging pooler port.');
  }
  if (user !== lock.databaseUser) {
    throw new Error('DATABASE_URL user must match the pinned Staging project-scoped user.');
  }
  if (parsed.pathname !== `/${lock.database}`) {
    throw new Error('DATABASE_URL must target the pinned postgres database.');
  }
  if (!value.toLowerCase().includes(lock.projectRef.toLowerCase())) {
    throw new Error('DATABASE_URL must contain the pinned Staging project reference.');
  }
  if (parsed.searchParams.get('sslmode') !== 'verify-full' || parsed.searchParams.getAll('sslmode').length !== 1) {
    throw new Error('DATABASE_URL must set sslmode=verify-full exactly once.');
  }
  for (const parameter of parsed.searchParams.keys()) {
    if (parameter !== 'sslmode') {
      throw new Error('DATABASE_URL contains an unsupported query parameter.');
    }
  }
  assertEnvironmentValue(env.STAGING_POOLER_HOST, 'STAGING_POOLER_HOST');
  if (env.STAGING_POOLER_HOST !== lock.poolerHost) {
    throw new Error('STAGING_POOLER_HOST must match the pinned Staging pooler host.');
  }

  return {
    host: parsed.hostname.toLowerCase(),
    port,
    database: lock.database,
    user,
    password,
  };
}

function validateCaFiles(env, lock) {
  if (!/^[a-f0-9]{64}$/.test(lock.caSha256)) {
    throw new Error('STAGING_CA_SHA256 is required. Set it to the SHA-256 hash of the independently reviewed Staging CA PEM.');
  }

  const configuredPaths = [...new Set([env.PGSSLROOTCERT, env.SSL_ROOT_CERT].filter(Boolean))];
  if (configuredPaths.length === 0) {
    throw new Error('Set PGSSLROOTCERT to the reviewed Staging CA PEM file.');
  }

  for (const caPath of configuredPaths) {
    const variable = env.PGSSLROOTCERT === caPath ? 'PGSSLROOTCERT' : 'SSL_ROOT_CERT';
    if (!path.isAbsolute(caPath)) {
      throw new Error(`${variable} must be an absolute path.`);
    }

    let caBytes;
    try {
      caBytes = fs.readFileSync(caPath);
    } catch {
      throw new Error(`${variable} does not point to a readable CA file.`);
    }
    const pem = caBytes.toString('utf8');
    if (!pem.includes('-----BEGIN CERTIFICATE-----') || !pem.includes('-----END CERTIFICATE-----')) {
      throw new Error(`${variable} must point to a PEM certificate.`);
    }
    const digest = crypto.createHash('sha256').update(caBytes).digest('hex');
    if (digest !== lock.caSha256) {
      throw new Error(`${variable} does not match STAGING_CA_SHA256; refusing to connect.`);
    }
  }

  return configuredPaths[0];
}

function collectStaticPreflightChecks(env = process.env) {
  const lock = getStagingLock(env);
  const checks = [];
  const databaseUrl = typeof env.DATABASE_URL === 'string' ? env.DATABASE_URL : '';
  let parsedDatabaseUrl = null;
  try {
    if (databaseUrl) parsedDatabaseUrl = new URL(databaseUrl);
  } catch {
    parsedDatabaseUrl = null;
  }

  function addCheck(label, validate) {
    try {
      validate();
      checks.push({ label, status: 'PASS' });
    } catch (error) {
      checks.push({
        label,
        status: 'FAIL',
        reason: error instanceof Error ? error.message : 'Validation failed.',
      });
    }
  }

  addCheck('SUPABASE_URL', () => validateSupabaseUrl(env.SUPABASE_URL, 'SUPABASE_URL', lock));
  addCheck('NEXT_PUBLIC_SUPABASE_URL', () => (
    validateSupabaseUrl(env.NEXT_PUBLIC_SUPABASE_URL, 'NEXT_PUBLIC_SUPABASE_URL', lock)
  ));
  if (env.STAGING_SUPABASE_URL) {
    addCheck('STAGING_SUPABASE_URL', () => (
      validateSupabaseUrl(env.STAGING_SUPABASE_URL, 'STAGING_SUPABASE_URL', lock)
    ));
  }
  addCheck('DATABASE_URL format and credentials', () => {
    assertEnvironmentValue(databaseUrl, 'DATABASE_URL');
    if (!parsedDatabaseUrl || !['postgres:', 'postgresql:'].includes(parsedDatabaseUrl.protocol)) {
      throw new Error('DATABASE_URL must be a valid PostgreSQL URL.');
    }
    if (parsedDatabaseUrl.hash) {
      throw new Error('DATABASE_URL must not contain a URL fragment.');
    }
    let password;
    try {
      password = decodeURIComponent(parsedDatabaseUrl.password);
    } catch {
      throw new Error('DATABASE_URL contains invalid URL encoding; its value is not displayed.');
    }
    if (!password || PLACEHOLDER_PATTERN.test(password)) {
      throw new Error('DATABASE_URL must contain a real Staging password, not a placeholder.');
    }
  });
  addCheck('Staging pooler host', () => {
    assertEnvironmentValue(env.STAGING_POOLER_HOST, 'STAGING_POOLER_HOST');
    if (env.STAGING_POOLER_HOST !== lock.poolerHost) {
      throw new Error('STAGING_POOLER_HOST must match the pinned Staging pooler host.');
    }
    if (!parsedDatabaseUrl || parsedDatabaseUrl.hostname.toLowerCase() !== lock.poolerHost) {
      throw new Error('DATABASE_URL host must match the pinned Staging pooler; localhost and template hosts are rejected.');
    }
  });
  addCheck('Project-scoped database user', () => {
    if (!parsedDatabaseUrl) throw new Error('DATABASE_URL must be a valid PostgreSQL URL.');
    let user;
    try {
      user = decodeURIComponent(parsedDatabaseUrl.username);
    } catch {
      throw new Error('DATABASE_URL contains invalid URL encoding; its value is not displayed.');
    }
    if (user !== lock.databaseUser) {
      throw new Error('DATABASE_URL user must match the pinned Staging project-scoped user.');
    }
  });
  addCheck('Database name and port', () => {
    if (!parsedDatabaseUrl) throw new Error('DATABASE_URL must be a valid PostgreSQL URL.');
    const port = parsedDatabaseUrl.port ? Number(parsedDatabaseUrl.port) : 5432;
    if (parsedDatabaseUrl.pathname !== `/${lock.database}` || port !== lock.port) {
      throw new Error('DATABASE_URL must target database postgres on port 5432.');
    }
  });
  addCheck('sslmode=verify-full', () => {
    if (!parsedDatabaseUrl || parsedDatabaseUrl.searchParams.get('sslmode') !== 'verify-full'
      || parsedDatabaseUrl.searchParams.getAll('sslmode').length !== 1) {
      throw new Error('DATABASE_URL must set sslmode=verify-full exactly once.');
    }
    for (const parameter of parsedDatabaseUrl.searchParams.keys()) {
      if (parameter !== 'sslmode') {
        throw new Error('DATABASE_URL contains an unsupported query parameter.');
      }
    }
  });
  addCheck('Production deny list', () => {
    for (const name of ['SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL', 'STAGING_SUPABASE_URL', 'DATABASE_URL']) {
      if (env[name]) rejectDeniedReference(env[name], name, lock);
    }
    for (const name of ['POSTGRES_URL', 'SUPABASE_DB_URL']) {
      if (env[name]) throw new Error(`${name} is not accepted; configure only the pinned Staging DATABASE_URL.`);
    }
    if (!databaseUrl.toLowerCase().includes(lock.projectRef.toLowerCase())) {
      throw new Error('DATABASE_URL must contain the pinned Staging project reference.');
    }
  });
  addCheck('CA file path', () => {
    const caPath = env.PGSSLROOTCERT || env.SSL_ROOT_CERT;
    assertEnvironmentValue(caPath, 'PGSSLROOTCERT (or SSL_ROOT_CERT)');
    if (!path.isAbsolute(caPath)) throw new Error('PGSSLROOTCERT must be an absolute path.');
    let pem;
    try {
      pem = fs.readFileSync(caPath, 'utf8');
    } catch {
      throw new Error('PGSSLROOTCERT does not point to a readable CA file.');
    }
    if (!pem.includes('-----BEGIN CERTIFICATE-----') || !pem.includes('-----END CERTIFICATE-----')) {
      throw new Error('PGSSLROOTCERT must point to a PEM certificate.');
    }
  });
  addCheck('CA SHA-256 pin', () => {
    if (!/^[a-f0-9]{64}$/i.test(env.STAGING_CA_SHA256 || '')) {
      throw new Error('STAGING_CA_SHA256 is required; hash the independently reviewed Staging CA PEM.');
    }
    const caPath = env.PGSSLROOTCERT || env.SSL_ROOT_CERT;
    if (!caPath || !path.isAbsolute(caPath)) {
      throw new Error('A readable absolute PGSSLROOTCERT (or SSL_ROOT_CERT) path is required to verify STAGING_CA_SHA256.');
    }
    let caBytes;
    try {
      caBytes = fs.readFileSync(caPath);
    } catch {
      throw new Error('A readable CA file is required to verify STAGING_CA_SHA256.');
    }
    const digest = crypto.createHash('sha256').update(caBytes).digest('hex');
    if (digest !== env.STAGING_CA_SHA256.toLowerCase()) {
      throw new Error('CA file hash does not match STAGING_CA_SHA256; refusing to connect.');
    }
  });

  checks.push({
    label: 'ALLOW_STAGING_MIGRATE',
    status: 'INFO',
    reason: 'Not required for static preflight; required as value 1 for apply.',
  });
  return checks;
}

function runStaticPreflight(env = process.env) {
  const checks = collectStaticPreflightChecks(env);
  const failures = checks.filter((check) => check.status === 'FAIL');
  if (failures.length > 0) {
    const report = formatPreflightSummary({ checks, passed: false });
    throw new Error(report);
  }

  const lock = getStagingLock(env);
  const connection = parseDatabaseUrl(env.DATABASE_URL, env, lock);
  const sslRootCert = validateCaFiles(env, lock);

  return {
    projectRef: lock.projectRef,
    supabaseUrl: lock.supabaseUrl,
    poolerHost: lock.poolerHost,
    minPgMajor: lock.minPgMajor,
    sslRootCert,
    caSha256: lock.caSha256,
    connection,
    checks,
    passed: true,
  };
}

function formatPreflightSummary(result) {
  const status = result.passed ? 'PASSED' : 'FAILED';
  const lines = result.checks.map((check) => {
    const detail = check.reason ? ` — ${check.reason}` : '';
    return `[${check.status}] ${check.label}${detail}`;
  });
  return [
    `Staging static preflight ${status} (no database connection; credentials redacted).`,
    ...lines,
  ].join('\n');
}

module.exports = {
  collectStaticPreflightChecks,
  formatPreflightSummary,
  parseDatabaseUrl,
  runStaticPreflight,
  validateCaFiles,
  validateSupabaseUrl,
};
