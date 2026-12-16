/* eslint-disable @typescript-eslint/no-require-imports */
const crypto = require('node:crypto');
const fs = require('node:fs');

function hashCaFile(filePath) {
  if (typeof filePath !== 'string' || filePath.trim() === '') {
    throw new Error('Provide PGSSLROOTCERT or a CA file path.');
  }

  let contents;
  try {
    contents = fs.readFileSync(filePath);
  } catch {
    throw new Error('CA file is missing or unreadable.');
  }

  const pem = contents.toString('utf8');
  if (!pem.includes('-----BEGIN CERTIFICATE-----') || !pem.includes('-----END CERTIFICATE-----')) {
    throw new Error('CA file is not a PEM certificate.');
  }

  return crypto.createHash('sha256').update(contents).digest('hex');
}

if (require.main === module) {
  try {
    const digest = hashCaFile(process.argv[2] || process.env.PGSSLROOTCERT);
    console.log(digest);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { hashCaFile };
