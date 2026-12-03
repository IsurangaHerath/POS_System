const { authed, closeDb } = require('./helpers');
const { ownerOrAdmin, getUserPermissions } = require('../src/middleware/rbac');

afterAll(closeDb);

describe('role-based access', () => {
    test('a cashier cannot list users', async () => {
        const api = await authed('cashier');
        const res = await api.get('/api/users');
        expect(res.status).toBe(403);
    });

    test('a cashier cannot create customers (no manage_customers permission)', async () => {
        const api = await authed('cashier');
        const res = await api.post('/api/customers').send({ name: 'Should Fail' });
        expect(res.status).toBe(403);
    });

    test('an admin can list users', async () => {
        const api = await authed('admin');
        const res = await api.get('/api/users');
        expect(res.status).toBe(200);
    });

    test('every role in the hierarchy has a permission list', () => {
        for (const role of ['owner', 'admin', 'manager', 'accountant', 'inventory_manager', 'cashier']) {
            expect(getUserPermissions(role).length).toBeGreaterThan(0);
        }
    });

    describe('ownerOrAdmin middleware', () => {
        const run = (user, params = {}) => {
            const next = jest.fn();
            const res = { status: jest.fn().mockReturnThis(), json: jest.fn().mockReturnThis() };
            ownerOrAdmin()({ user, params, body: {} }, res, next);
            return { next, res };
        };

        test('owner role passes (regression: only admin was allowed)', () => {
            expect(run({ id: 1, role: 'owner', username: 'o' }, { userId: '99' }).next).toHaveBeenCalled();
        });

        test('admin passes', () => {
            expect(run({ id: 1, role: 'admin', username: 'a' }, { userId: '99' }).next).toHaveBeenCalled();
        });

        test('a user can access their own resource only', () => {
            expect(run({ id: 7, role: 'cashier', username: 'c' }, { userId: '7' }).next).toHaveBeenCalled();
            const other = run({ id: 7, role: 'cashier', username: 'c' }, { userId: '8' });
            expect(other.next).not.toHaveBeenCalled();
            expect(other.res.status).toHaveBeenCalledWith(403);
        });
    });
});
