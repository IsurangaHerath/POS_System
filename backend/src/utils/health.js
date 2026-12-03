/**
 * Runtime health state shared between server startup and GET /api/health.
 *
 * server.js records whether startup migrations succeeded; the health endpoint
 * reports it so a deploy with a broken migration fails its smoke test instead
 * of silently serving traffic against an unmigrated database.
 */

const db = require('../config/database');

const startedAt = Date.now();

// 'pending' until server.js records the outcome; tests/app-only use stays 'pending'.
let migrationStatus = 'pending';

const setMigrationStatus = (status) => {
    migrationStatus = status;
};

// Render sets RENDER_GIT_COMMIT; APP_VERSION allows overriding elsewhere.
const getVersion = () => process.env.RENDER_GIT_COMMIT || process.env.APP_VERSION || 'dev';

/**
 * Builds the health report. Never includes secrets or configuration details.
 * @returns {Promise<{ healthy: boolean, body: Object }>}
 */
const getHealth = async () => {
    let dbOk = false;
    let latencyMs = null;
    const t0 = Date.now();
    try {
        await db.query('SELECT 1');
        dbOk = true;
        latencyMs = Date.now() - t0;
    } catch (error) {
        dbOk = false;
    }

    const healthy = dbOk && migrationStatus !== 'failed';
    return {
        healthy,
        body: {
            success: healthy,
            status: healthy ? 'ok' : 'degraded',
            version: getVersion(),
            uptime_s: Math.round((Date.now() - startedAt) / 1000),
            db: { ok: dbOk, latency_ms: latencyMs },
            migrations: migrationStatus,
            timestamp: new Date().toISOString()
        }
    };
};

module.exports = { setMigrationStatus, getHealth, getVersion };
