/**
 * Shared helpers for integration tests.
 */
const request = require('supertest');
const app = require('../src/app');
const database = require('../src/config/database');

const SEED_PASSWORD = 'password123';
const tokenCache = {};

/** Logs in a seeded user (admin, manager, cashier, owner, ...) and returns tokens. */
const login = async (username) => {
    const res = await request(app).post('/api/auth/login').send({ username, password: SEED_PASSWORD });
    if (res.status !== 200) {
        throw new Error(`Login failed for ${username}: ${res.status} ${JSON.stringify(res.body)}`);
    }
    return res.body.data.tokens;
};

/** Cached access token for a seeded user. */
const tokenFor = async (username) => {
    if (!tokenCache[username]) {
        tokenCache[username] = (await login(username)).accessToken;
    }
    return tokenCache[username];
};

const authed = async (username) => {
    const token = await tokenFor(username);
    const wrap = (method) => (url) => request(app)[method](url).set('Authorization', `Bearer ${token}`);
    return { get: wrap('get'), post: wrap('post'), put: wrap('put'), delete: wrap('delete') };
};

/** A seeded product with at least `minStock` units. */
const productWithStock = async (minStock = 10) => {
    const row = await database.getOne(
        'SELECT id, selling_price, tax_rate, quantity_in_stock FROM products WHERE is_active = 1 AND quantity_in_stock >= ? ORDER BY quantity_in_stock DESC LIMIT 1',
        [minStock]
    );
    if (!row) throw new Error(`No seeded product with ${minStock}+ stock`);
    return row;
};

const stockOf = async (productId) => {
    const row = await database.getOne('SELECT quantity_in_stock FROM products WHERE id = ?', [productId]);
    return Number(row.quantity_in_stock);
};

const closeDb = () => database.closeConnection();

module.exports = { app, request, login, tokenFor, authed, productWithStock, stockOf, closeDb, SEED_PASSWORD };
