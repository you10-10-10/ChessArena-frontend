/* eslint-disable @typescript-eslint/no-require-imports */
const { runReadOnlyDatabaseCheck, sanitizeError } = require('./migrate-staging');

if (require.main === module) {
  runReadOnlyDatabaseCheck()
    .then((result) => {
      console.log(
        `Read-only Staging checks passed: project=${result.projectRef}, PostgreSQL=${result.serverVersionMajor}, applied=${result.appliedMigrationCount}, pending=${result.pendingMigrationCount}.`
      );
    })
    .catch((error) => {
      const code = error && error.code ? ` (${error.code})` : '';
      console.error(`Read-only Staging check failed${code}: ${sanitizeError(error)}`);
      process.exitCode = 1;
    });
}

module.exports = { runReadOnlyDatabaseCheck };
