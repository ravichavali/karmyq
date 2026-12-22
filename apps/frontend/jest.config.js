const nextJest = require('next/jest')
const { withWorkerCap } = require('../../scripts/jest-worker-cap')

const createJestConfig = nextJest({
  // Provide the path to your Next.js app to load next.config.js and .env files in your test environment
  dir: './',
})

// Add any custom config to be passed to Jest
const customJestConfig = {
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  testEnvironment: '<rootDir>/tests/jsdom-environment.js',
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
    // Sprint 111 — D3 v7 is ESM-only and next/jest forces its own transformIgnorePatterns, so jest
    // can't transpile it. Map the `d3` barrel to its UMD/CJS dist bundle so TrustGraphHEB's renderer
    // tests can run the real D3 (select/hierarchy/cluster/lineRadial/zoom) in jsdom.
    '^d3$': '<rootDir>/../../node_modules/d3/dist/d3.min.js',
  },
  collectCoverageFrom: [
    'src/**/*.{js,jsx,ts,tsx}',
    '!src/**/*.d.ts',
    '!src/**/*.stories.{js,jsx,ts,tsx}',
    '!src/**/__tests__/**',
  ],
  testMatch: [
    '<rootDir>/src/**/__tests__/**/*.{js,jsx,ts,tsx}',
    '<rootDir>/src/**/*.{spec,test}.{js,jsx,ts,tsx}',
    '<rootDir>/tests/**/*.{spec,test}.{js,jsx,ts,tsx}',
  ],
}

// createJestConfig is exported this way to ensure that next/jest can load the Next.js config which is async
module.exports = createJestConfig(withWorkerCap(customJestConfig))
