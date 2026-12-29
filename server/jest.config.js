/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',



  
  testMatch: ['**/tests/**/*.test.js'],
  setupFiles: ['<rootDir>/tests/setup.js'],
  // mongodb-memory-server boots a fresh mongod; keep suites serial.
  maxWorkers: 1,
  testTimeout: 90000,
  verbose: true,
  collectCoverageFrom: ['src/**/*.js', '!src/index.js'],
}
