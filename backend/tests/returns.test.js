const { authed, productWithStock, stockOf, closeDb } = require('./helpers');

afterAll(closeDb);

const sell = async (api, productId, quantity) => {
    const res = await api.post('/api/sales').send({ items: [{ product_id: productId, quantity }], payment_method: 'cash', amount_paid: 10000000 });
    expect(res.status).toBe(201);
    return res.body.data;
};

describe('returns', () => {
    let api;
    beforeAll(async () => { api = await authed('admin'); });

    test('a return restores stock and refunds the original price', async () => {
        const product = await productWithStock(5);
        const sale = await sell(api, product.id, 2);
        const afterSale = await stockOf(product.id);

        const res = await api.post('/api/returns').send({
            sale_id: sale.id,
            refund_method: 'card',
            items: [{ product_id: product.id, quantity: 2 }]
        });

        expect(res.status).toBe(201);
        expect(res.body.data.return_number).toMatch(/^RTN\d{12}$/);
        expect(Number(res.body.data.refund_amount)).toBeCloseTo(Number(sale.total_amount), 2);
        expect(await stockOf(product.id)).toBe(afterSale + 2);
    });

    test('cannot return more than was sold across several returns', async () => {
        const product = await productWithStock(5);
        const sale = await sell(api, product.id, 2);

        const first = await api.post('/api/returns').send({ sale_id: sale.id, refund_method: 'card', items: [{ product_id: product.id, quantity: 2 }] });
        expect(first.status).toBe(201);

        const second = await api.post('/api/returns').send({ sale_id: sale.id, refund_method: 'card', items: [{ product_id: product.id, quantity: 1 }] });
        expect(second.status).toBe(400);
    });

    test('a client-sent higher unit price is never refunded', async () => {
        const product = await productWithStock(5);
        const sale = await sell(api, product.id, 1);
        const res = await api.post('/api/returns').send({
            sale_id: sale.id,
            refund_method: 'card',
            items: [{ product_id: product.id, quantity: 1, unit_price: 99999999 }]
        });
        expect(res.status).toBe(201);
        expect(Number(res.body.data.refund_amount)).toBeLessThanOrEqual(Number(sale.total_amount) + 0.01);
    });

    test('two concurrent returns of the last unit: only one succeeds (regression: missing row lock)', async () => {
        const product = await productWithStock(5);
        const sale = await sell(api, product.id, 1);
        const afterSale = await stockOf(product.id);

        const results = await Promise.all([1, 2].map(() =>
            api.post('/api/returns').send({ sale_id: sale.id, refund_method: 'card', items: [{ product_id: product.id, quantity: 1 }] })
        ));

        expect(results.filter((r) => r.status === 201)).toHaveLength(1);
        expect(await stockOf(product.id)).toBe(afterSale + 1);
    });
});
