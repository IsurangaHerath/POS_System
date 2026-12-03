/**
 * Jest configuration.
 *
 * Integration tests run against a real MySQL database (DB_NAME must end in
 * "_test"); tests/setup/globalSetup.js recreates it from database/schema.sql
 * and database/seed.sql and runs the startup migrations before the suite.
 * Files share that database, so they run serially (maxWorkers: 1).
 */
module.exports = {
    testEnvironment: 'node',
    roots: ['<rootDir>/tests'],
    setupFiles: ['<rootDir>/tests/setup/env.js'],
    globalSetup: '<rootDir>/tests/setup/globalSetup.js',
    maxWorkers: 1,
    testTimeout: 30000,
    collectCoverageFrom: ['src/**/*.js', '!src/migrations/**'],
    coverageReporters: ['text-summary', 'json-summary', 'lcov']
};
