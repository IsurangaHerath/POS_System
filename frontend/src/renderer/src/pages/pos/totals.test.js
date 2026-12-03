import { describe, expect, test } from 'vitest';
import { calculateTotals, quickCashSuggestions } from './totals';

describe('calculateTotals (must match backend saleController.createSale)', () => {
    const cart = [
        { price: '1000.00', quantity: 2, tax_rate: '10' }, // 2000 + 200 tax
        { price: 500, quantity: 1, tax_rate: 0 }           // 500, no tax
    ];

    test('per-product tax, no discount', () => {
        const t = calculateTotals(cart, { type: 'percentage', value: 0 });
        expect(t.subtotal).toBe(2500);
        expect(t.taxAmount).toBe(200);
        expect(t.total).toBe(2700);
        expect(t.itemCount).toBe(3);
    });

    test('percentage discount is taken off after tax', () => {
        const t = calculateTotals(cart, { type: 'percentage', value: 10 });
        expect(t.discountAmount).toBe(250);
        expect(t.total).toBe(2450); // 2500 + 200 - 250
    });

    test('fixed discount is capped at the subtotal and never negative', () => {
        expect(calculateTotals(cart, { type: 'fixed', value: 999999 }).discountAmount).toBe(2500);
        expect(calculateTotals(cart, { type: 'fixed', value: -50 }).discountAmount).toBe(0);
    });

    test('missing tax_rate counts as zero and total rounds to cents', () => {
        const t = calculateTotals([{ price: 33.333, quantity: 3 }]);
        expect(t.taxAmount).toBe(0);
        expect(t.total).toBe(100);
    });

    test('empty cart', () => {
        expect(calculateTotals([])).toMatchObject({ subtotal: 0, total: 0, itemCount: 0 });
    });
});

describe('quickCashSuggestions', () => {
    test('rounds up to the next notes above the total', () => {
        expect(quickCashSuggestions(1340)).toEqual([1400, 1500, 2000, 5000]);
    });

    test('skips amounts equal to the total and de-duplicates', () => {
        expect(quickCashSuggestions(1000)).toEqual([2000, 5000]);
    });

    test('no suggestions for a zero or invalid total', () => {
        expect(quickCashSuggestions(0)).toEqual([]);
        expect(quickCashSuggestions(NaN)).toEqual([]);
    });
});
