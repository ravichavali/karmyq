const { withWorkerCap } = require('../../scripts/jest-worker-cap');

module.exports = withWorkerCap({
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  testMatch: ['**/*.test.ts'],
  // Sprint 156: DB-dependent WIP suites live in tests/db-wip/ and are selected only by `npm run test:db-wip`.
  testPathIgnorePatterns: ['/node_modules/', '<rootDir>/tests/db-wip/'],
  collectCoverageFrom: [
    'src/services/**/*.ts',
    '!src/**/*.d.ts',
  ],
  coverageProvider: 'v8',
  coverageThreshold: {
    global: {
      branches: 60,
      functions: 60,
      lines: 60,
      statements: 60,
    },
  },
});
