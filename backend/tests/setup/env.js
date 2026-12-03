/**
 * Test environment defaults (CI overrides DB_* through the workflow).
 * Defaults target the local docker-compose MySQL on port 3307.
 */
const crypto = require('crypto');

const defaults = {
    NODE_ENV: 'test',
    DB_HOST: '127.0.0.1',
    DB_PORT: '3307',
    DB_USER: 'root',
    DB_PASSWORD: process.env.DB_ROOT_PASSWORD || 'rootpass',
    DB_NAME: 'pos_test',
    // Random per test process: tokens are issued and verified in the same process.
    JWT_SECRET: crypto.randomBytes(32).toString('hex'),
    JWT_REFRESH_SECRET: crypto.randomBytes(32).toString('hex'),
    AUTH_RATE_LIMIT_MAX: '10000',
    RATE_LIMIT_MAX_REQUESTS: '100000',
    LOG_LEVEL: 'error',
    ALLOWED_ORIGINS: 'http://localhost:5173'
};

for (const [key, value] of Object.entries(defaults)) {
    if (process.env[key] === undefined || process.env[key] === '') {
        process.env[key] = value;
    }
}
