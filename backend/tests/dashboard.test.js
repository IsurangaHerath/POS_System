const { authed, productWithStock, closeDb } = require('./helpers');

afterAll(closeDb);

describe('GET /api/dashboard/sales-chart', () => {
    let api;
    let saleTotal;

    beforeAll(async () => {
        api = await authed('admin');
        const product = await productWithStock(2);
        const res = await api.post('/api/sales').send({ items: [{ product_id: product.id, quantity: 1 }], payment_method: 'card' });
        expect(res.status).toBe(201);
        saleTotal = Number(res.body.data.total_amount);
    });

    const chart = async (period) => {
        const res = await api.get(`/api/dashboard/sales-chart?period=${period}`);
        expect(res.status).toBe(200);
        return res.body.data;
    };

    test('day returns all 24 hourly buckets, including empty ones', async () => {
        const data = await chart('day');
        expect(data.points).toHaveLength(24);
        expect(data.points[0].label).toBe('00:00');
        expect(data.points.every((p) => typeof p.value === 'number')).toBe(true);
        expect(data.total).toBeGreaterThanOrEqual(saleTotal - 0.01);
    });

    test('week returns 7 consecutive days ending today', async () => {
        const data = await chart('week');
        expect(data.points).toHaveLength(7);
        const keys = data.points.map((p) => p.key);
        expect([...keys].sort()).toEqual(keys);
        expect(data.points[6].value).toBeGreaterThanOrEqual(saleTotal - 0.01);
    });

    test('month and year buckets run up to today', async () => {
        const month = await chart('month');
        const year = await chart('year');
        expect(month.points.length).toBeGreaterThanOrEqual(1);
        expect(month.points.length).toBeLessThanOrEqual(31);
        expect(year.points.length).toBeGreaterThanOrEqual(1);
        expect(year.points.length).toBeLessThanOrEqual(12);
        expect(year.points[0].label).toBe('Jan');
    });

    test('unknown period falls back to week and keeps the legacy shape', async () => {
        const data = await chart('bogus');
        expect(data.period).toBe('week');
        expect(data.labels).toHaveLength(7);
        expect(data.datasets[0].data).toHaveLength(7);
    });
});
