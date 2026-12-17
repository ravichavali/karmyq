// Sprint 156: explicit selection of the DB-dependent WIP suites (tests/db-wip/). The default config's
// testPathIgnorePatterns excludes this directory, so routine scripts cannot discover it; this config does.
// Run it only through `npm run test:db-wip` (scripts/run-db-wip-tests.sh), which provisions the disposable
// Compose database. The first setup file, tests/destructive/setup.ts, runs before any suite or service module
// loads: it refuses a target without a matching provisioning marker, then points DATABASE_URL at the validated
// URL and clears DB_*. DATABASE_URL and DB_* from the shell are never a target; the default config's
// setupFilesAfterEnv sets DB_* again later, but this service's pool prefers DATABASE_URL.
const path = require('path');
const base = require('./jest.config');

module.exports = {
  ...base,
  testMatch: ['<rootDir>/tests/db-wip/**/*.test.ts'],
  testPathIgnorePatterns: ['/node_modules/'],
  setupFiles: [path.join(__dirname, '../../tests/destructive/setup.ts'), ...(base.setupFiles || [])],
};
