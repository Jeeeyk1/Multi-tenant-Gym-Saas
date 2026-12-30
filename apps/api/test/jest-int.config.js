/**
 * Integration tests: the real Nest app on a real Postgres and Redis (see docs/03-engineering/testing.md).
 * Kept apart from the unit tests (src/**\/*.spec.ts), which never touch a database.
 */
module.exports = {
  rootDir: '..',
  moduleFileExtensions: ['js', 'json', 'ts'],
  testMatch: ['<rootDir>/test/integration/**/*.int-spec.ts'],
  transform: { '^.+\\.ts$': ['ts-jest', { tsconfig: '<rootDir>/test/tsconfig.json' }] },
  // The real SDK is ESM-only and sends pushes; the stub does neither.
  moduleNameMapper: { '^expo-server-sdk$': '<rootDir>/test/integration/support/expo-server-sdk.stub.ts' },
  testEnvironment: 'node',
  globalSetup: '<rootDir>/test/integration/setup/global-setup.ts',
  globalTeardown: '<rootDir>/test/integration/setup/global-teardown.ts',
  setupFiles: ['<rootDir>/test/integration/setup/set-env.ts'],
  // One app and one database: files run one after another.
  maxWorkers: 1,
  testTimeout: 60_000,
};
