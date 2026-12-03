const { app, request, login, closeDb, SEED_PASSWORD } = require('./helpers');

afterAll(closeDb);

describe('auth', () => {
    test('login returns access + refresh tokens and permissions', async () => {
        const res = await request(app).post('/api/auth/login').send({ username: 'admin', password: SEED_PASSWORD });
        expect(res.status).toBe(200);
        expect(res.body.data.tokens.accessToken).toBeTruthy();
        expect(res.body.data.tokens.refreshToken).toBeTruthy();
        expect(Array.isArray(res.body.data.user.permissions)).toBe(true);
        expect(res.body.data.user).not.toHaveProperty('password_hash');
    });

    test('wrong password is rejected', async () => {
        const res = await request(app).post('/api/auth/login').send({ username: 'admin', password: 'nope-nope' });
        expect(res.status).toBe(401);
    });

    test('/auth/me returns the user with permissions', async () => {
        const { accessToken } = await login('cashier');
        const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${accessToken}`);
        expect(res.status).toBe(200);
        expect(res.body.data.role).toBe('cashier');
        expect(res.body.data.permissions).toEqual(expect.arrayContaining(['create_returns']));
        expect(res.body.data.permissions).not.toContain('manage_users');
    });

    test('refresh token issues a new token pair that works', async () => {
        const { refreshToken } = await login('manager');
        const res = await request(app).post('/api/auth/refresh').send({ refreshToken });
        expect(res.status).toBe(200);
        const { accessToken } = res.body.data;
        const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${accessToken}`);
        expect(me.status).toBe(200);
        expect(me.body.data.username).toBe('manager');
    });

    test('invalid refresh token is rejected', async () => {
        const res = await request(app).post('/api/auth/refresh').send({ refreshToken: 'not-a-token' });
        expect(res.status).toBe(401);
    });

    test('protected routes require a token', async () => {
        const res = await request(app).get('/api/products');
        expect(res.status).toBe(401);
    });
});
