// Sprint 156: explicit selection of the DB-writing WIP suites (tests/db-wip/). The default config's
// testPathIgnorePatterns excludes this directory, so routine scripts cannot discover it; this config does.
// Needs a migrated, disposable Postgres. Run with an explicit disposable DATABASE_URL (see tests/claude.md): npm run test:db-wip
const base = require('./jest.config');

module.exports = {
  ...base,
  testMatch: ['<rootDir>/tests/db-wip/**/*.test.ts'],
  testPathIgnorePatterns: ['/node_modules/'],
};
