const { authed, productWithStock, stockOf, closeDb } = require('./helpers');

afterAll(closeDb);

describe('sales', () => {
    let api;
    beforeAll(async () => { api = await authed('admin'); });

    test('a sale decrements stock and uses the database price, not the client price', async () => {
        const product = await productWithStock(5);
        const before = await stockOf(product.id);

        const res = await api.post('/api/sales').send({
            items: [{ product_id: product.id, quantity: 2, unit_price: 1 }],
            payment_method: 'card'
        });

        expect(res.status).toBe(201);
        const sale = res.body.data;
        expect(sale.invoice_number).toMatch(/^INV\d{12}$/);
        expect(Number(sale.items[0].unit_price)).toBeCloseTo(Number(product.selling_price), 2);
        const expectedTax = (Number(product.selling_price) * 2 * Number(product.tax_rate || 0)) / 100;
        expect(Number(sale.tax_amount)).toBeCloseTo(expectedTax, 2);
        expect(await stockOf(product.id)).toBe(before - 2);
    });

    test('selling more than in stock is rejected', async () => {
        const product = await productWithStock(1);
        const stock = await stockOf(product.id);
        const res = await api.post('/api/sales').send({
            items: [{ product_id: product.id, quantity: stock + 1 }],
            payment_method: 'card'
        });
        expect(res.status).toBeGreaterThanOrEqual(400);
        expect(await stockOf(product.id)).toBe(stock);
    });

    test('concurrent sales get unique invoice numbers and exact stock (regression: COUNT(*)+1 race)', async () => {
        const product = await productWithStock(25);
        const before = await stockOf(product.id);
        const N = 20;

        const results = await Promise.all(Array.from({ length: N }, () =>
            api.post('/api/sales').send({ items: [{ product_id: product.id, quantity: 1 }], payment_method: 'card' })
        ));

        const ok = results.filter((r) => r.status === 201);
        expect(ok).toHaveLength(N);
        const numbers = ok.map((r) => r.body.data.invoice_number);
        expect(new Set(numbers).size).toBe(N);
        expect(await stockOf(product.id)).toBe(before - N);
    });
});
