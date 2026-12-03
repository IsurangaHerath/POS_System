const { authed, productWithStock, closeDb } = require('./helpers');

afterAll(closeDb);

describe('customers and credit', () => {
    let api;
    let customer;

    beforeAll(async () => {
        api = await authed('admin');
        const res = await api.post('/api/customers').send({ name: `Test Customer ${Date.now()}`, phone: '0770000000', credit_limit: 100000000 });
        expect(res.status).toBe(201);
        customer = res.body.data;
    });

    const balanceOf = async () => Number((await api.get(`/api/customers/${customer.id}`)).body.data.balance);

    test('statement loads (regression: undefined tx crashed it)', async () => {
        const res = await api.get(`/api/customers/${customer.id}/statement`);
        expect(res.status).toBe(200);
        expect(Array.isArray(res.body.data.entries)).toBe(true);
    });

    test('a credit sale raises the balance and appears on the statement', async () => {
        const product = await productWithStock(2);
        const before = await balanceOf();
        const res = await api.post('/api/sales').send({
            items: [{ product_id: product.id, quantity: 1 }],
            payment_method: 'credit',
            customer_id: customer.id
        });
        expect(res.status).toBe(201);
        const total = Number(res.body.data.total_amount);
        expect(await balanceOf()).toBeCloseTo(before + total, 2);

        const st = await api.get(`/api/customers/${customer.id}/statement`);
        const entry = st.body.data.entries.find((e) => e.type === 'sale' && e.reference_no === res.body.data.invoice_number);
        expect(Number(entry.amount)).toBeCloseTo(total, 2);
    });

    test('a fully paid cash sale to the customer is not charged to credit', async () => {
        const product = await productWithStock(2);
        const before = await balanceOf();
        const res = await api.post('/api/sales').send({
            items: [{ product_id: product.id, quantity: 1 }],
            payment_method: 'cash',
            amount_paid: 100000000,
            customer_id: customer.id
        });
        expect(res.status).toBe(201);
        expect(await balanceOf()).toBeCloseTo(before, 2);

        const st = await api.get(`/api/customers/${customer.id}/statement`);
        const entry = st.body.data.entries.find((e) => e.reference_no === res.body.data.invoice_number);
        expect(Number(entry.amount)).toBe(0);
    });

    test('recording a payment reduces the balance', async () => {
        const before = await balanceOf();
        const res = await api.post(`/api/customers/${customer.id}/payments`).send({ amount: 100, method: 'cash' });
        expect(res.status).toBe(200);
        expect(await balanceOf()).toBeCloseTo(before - 100, 2);
    });
});
