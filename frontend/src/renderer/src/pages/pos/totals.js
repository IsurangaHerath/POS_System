/**
 * POS cart maths. Mirrors backend saleController.createSale so the cashier
 * sees the same total the server will charge (the server remains authoritative):
 *   - tax is per product: line amount × product.tax_rate %
 *   - the invoice discount is taken off after tax
 *   - total is rounded to 2 decimals
 */

const num = (v) => parseFloat(v) || 0;
const round2 = (v) => Math.round(v * 100) / 100;

/**
 * @param {Array<{price:number|string, quantity:number, tax_rate?:number|string}>} cart
 * @param {{type:'percentage'|'fixed', value:number}} discount
 */
export const calculateTotals = (cart, discount = { type: 'percentage', value: 0 }) => {
    const subtotal = cart.reduce((sum, item) => sum + num(item.price) * item.quantity, 0);
    const rawDiscount = discount.type === 'percentage'
        ? (subtotal * num(discount.value)) / 100
        : num(discount.value);
    const discountAmount = Math.min(subtotal, Math.max(0, rawDiscount));
    const taxAmount = cart.reduce(
        (sum, item) => sum + (num(item.price) * item.quantity * num(item.tax_rate)) / 100,
        0
    );
    const total = round2(subtotal + taxAmount - discountAmount);
    const itemCount = cart.reduce((sum, item) => sum + item.quantity, 0);
    return { subtotal, discountAmount, taxAmount, total, itemCount };
};

// Sri Lankan note denominations used for quick-cash suggestions.
export const DENOMINATIONS = [100, 500, 1000, 2000, 5000];

/**
 * Suggested cash amounts: the total rounded up to each note size, above the
 * total, de-duplicated, smallest first, at most `limit`.
 */
export const quickCashSuggestions = (total, limit = 4) => {
    if (!(total > 0)) return [];
    const values = DENOMINATIONS.map((d) => Math.ceil(total / d) * d).filter((v) => v > total);
    return [...new Set(values)].sort((a, b) => a - b).slice(0, limit);
};
