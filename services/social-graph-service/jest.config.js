const { withWorkerCap } = require('../../scripts/jest-worker-cap');

module.exports = withWorkerCap({
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  testMatch: ['**/*.test.ts'],
  // Sprint 156: DB-dependent WIP suites live in tests/db-wip/ and are selected only by `npm run test:db-wip`.
  testPathIgnorePatterns: ['/node_modules/', '<rootDir>/tests/db-wip/'],
  collectCoverageFrom: [
    'src/**/*.ts',
    '!src/index.ts', // Exclude main entry point
    '!src/config/**', // Exclude config files
  ],
  coverageDirectory: 'coverage',
  coverageReporters: ['text', 'lcov', 'html'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  setupFilesAfterEnv: ['<rootDir>/tests/integration/setup.ts'],
  testTimeout: 10000,
});
