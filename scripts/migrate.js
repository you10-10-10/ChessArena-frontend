/* eslint-disable @typescript-eslint/no-require-imports */
const { main, runMigrations, sanitizeError } = require('./migrate-staging');

if (require.main === module) {
  main().catch((error) => {
    const code = error && error.code ? ` (${error.code})` : '';
    console.error(`Staging migration command failed${code}: ${sanitizeError(error)}`);
    process.exitCode = 1;
  });
}

module.exports = { runMigrations };
