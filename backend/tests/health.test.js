const { app, request, closeDb } = require('./helpers');
const { setMigrationStatus } = require('../src/utils/health');

afterAll(closeDb);

describe('GET /api/health', () => {
    afterEach(() => setMigrationStatus('pending'));

    test('reports database ok and the app version', async () => {
        const res = await request(app).get('/api/health');
        expect(res.status).toBe(200);
        expect(res.body.status).toBe('ok');
        expect(res.body.db.ok).toBe(true);
        expect(typeof res.body.db.latency_ms).toBe('number');
        expect(res.body.version).toBeTruthy();
    });

    test('returns 503 when startup migrations failed', async () => {
        setMigrationStatus('failed');
        const res = await request(app).get('/api/health');
        expect(res.status).toBe(503);
        expect(res.body.status).toBe('degraded');
        expect(res.body.migrations).toBe('failed');
    });

    test('does not leak configuration', async () => {
        const res = await request(app).get('/api/health');
        const text = JSON.stringify(res.body);
        expect(text).not.toMatch(/password|secret|DB_HOST|NODE_ENV/i);
    });
});
