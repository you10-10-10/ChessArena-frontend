const projectRef = 'hyrywxocvjnbdzwojfds';

const STAGING_LOCK = Object.freeze({
  projectRef,
  supabaseUrl: `https://${projectRef}.supabase.co`,
  poolerHost: 'aws-1-eu-north-1.pooler.supabase.com',
  port: 5432,
  database: 'postgres',
  databaseUser: `postgres.${projectRef}`,
  minPgMajor: 15,
  caSha256: '',
  PRODUCTION_DENY_REFS: Object.freeze([
    'scvlesqzxkpijukxzfof',
  ]),
});

function getStagingLock(env = process.env) {
  const caSha256 = env.STAGING_CA_SHA256 || STAGING_LOCK.caSha256;
  return {
    ...STAGING_LOCK,
    caSha256: typeof caSha256 === 'string' ? caSha256.trim().toLowerCase() : '',
  };
}

module.exports = {
  STAGING_LOCK,
  getStagingLock,
};
