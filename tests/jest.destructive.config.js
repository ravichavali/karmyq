/**
 * Sprint 156: dedicated Jest config for the destructive Sprint 117 reset suite.
 *
 * Standalone on purpose: it does NOT spread jest.config.js (whose default ignores destructive/)
 * and does NOT load tests/setup.ts (which dotenv-loads demo env and defaults DATABASE_URL to the
 * developer database). Its only setup is destructive/setup.ts, which fails closed unless a
 * provisioned disposable target is supplied. Run it through scripts/run-destructive-reset-test.sh.
 */
const { withWorkerCap } = require('../scripts/jest-worker-cap');
const defaults = require('./jest.config');

module.exports = withWorkerCap({
  testEnvironment: 'node',
  roots: ['<rootDir>/destructive'],
  testMatch: ['**/*.integration.test.ts'],
  transform: defaults.transform,
  moduleNameMapper: defaults.moduleNameMapper,
  moduleFileExtensions: defaults.moduleFileExtensions,
  setupFiles: ['<rootDir>/destructive/setup.ts'],
  verbose: true,
  testTimeout: 60000,
  maxWorkers: 1,
});
