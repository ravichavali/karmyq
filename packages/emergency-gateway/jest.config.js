/** @type {import('jest').Config} */
const { withWorkerCap } = require('../../scripts/jest-worker-cap');

module.exports = withWorkerCap({
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  testMatch: ['**/*.test.ts'],
  transform: {
    '^.+\\.ts$': 'ts-jest',
    // The Meshtastic schemas and their protobuf runtime ship as ES modules only.
    '^.+\\.js$': ['ts-jest', { tsconfig: { allowJs: true, module: 'commonjs' } }],
  },
  transformIgnorePatterns: ['/node_modules/(?!(@meshtastic|@bufbuild)/)'],
});
