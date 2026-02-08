module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/test'],
  testMatch: ['**/e2e/**/*.test.ts'],
  transform: {
    '^.+\\.tsx?$': 'ts-jest'
  },
  testTimeout: 60000,
  maxWorkers: 1,
  verbose: true,
  setupFilesAfterEnv: ['<rootDir>/test/setup.ts'],
};
