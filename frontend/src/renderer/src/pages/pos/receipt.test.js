import { describe, expect, test } from 'vitest';
import { buildReceiptHtml, escapeHtml } from './receipt';

const formatPrice = (v) => `Rs ${Number(v).toFixed(2)}`;

const sale = {
    invoice_number: 'INV202612030001',
    sale_date: '2026-12-03T10:15:00Z',
    subtotal: 2500,
    discount_amount: 0,
    tax_amount: 200,
    total_amount: 2700,
    change_amount: 300,
    amount_due: 0
};

describe('escapeHtml', () => {
    test('escapes HTML special characters', () => {
        expect(escapeHtml(`<img src=x onerror="alert('x')">&`))
            .toBe('&lt;img src=x onerror=&quot;alert(&#39;x&#39;)&quot;&gt;&amp;');
    });

    test('handles null and numbers', () => {
        expect(escapeHtml(null)).toBe('');
        expect(escapeHtml(42)).toBe('42');
    });
});

describe('buildReceiptHtml', () => {
    const build = (overrides = {}) => buildReceiptHtml({
        sale,
        items: [{ name: 'Tea <b>500g</b>', quantity: 2, price: 1250 }],
        payments: [{ method: 'cash', amount: 3000 }],
        store: { store_name: 'Kade & Sons', receipt_footer: 'Thank you!' },
        cashierName: 'Nimal',
        formatPrice,
        ...overrides
    });

    test('uses the server totals, not recomputed ones', () => {
        const html = build();
        expect(html).toContain('Rs 2700.00');
        expect(html).toContain('Rs 200.00');
        expect(html).toContain('INV202612030001');
    });

    test('escapes product names and store details (no HTML injection)', () => {
        const html = build();
        expect(html).not.toContain('<b>500g</b>');
        expect(html).toContain('Tea &lt;b&gt;500g&lt;/b&gt;');
        expect(html).toContain('Kade &amp; Sons');
    });

    test('shows change and payment method label', () => {
        const html = build();
        expect(html).toContain('Change');
        expect(html).toContain('Cash');
    });

    test('is sized for 80mm thermal paper', () => {
        expect(build()).toContain('size: 80mm auto');
    });
});
