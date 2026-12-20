/** @type {import('jest').Config} */
const { withWorkerCap } = require('../../scripts/jest-worker-cap');

module.exports = withWorkerCap({
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  testMatch: ['**/*.test.ts'],
  transform: {
    '^.+\\.ts$': 'ts-jest',
  },
});
