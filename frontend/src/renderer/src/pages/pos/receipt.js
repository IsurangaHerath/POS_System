/**
 * Receipt rendering for 80mm thermal printers.
 *
 * Builds a self-contained HTML document from the server's sale record
 * (authoritative totals) and prints it through a hidden iframe, which is
 * not affected by popup blockers.
 */

export const escapeHtml = (value) =>
    String(value ?? '').replace(/[&<>"']/g, (ch) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));

export const PAYMENT_LABELS = {
    cash: 'Cash',
    card: 'Card',
    qr: 'LankaQR',
    bank_transfer: 'Bank Transfer',
    credit: 'Credit',
    mixed: 'Split'
};

const resolveLogoUrl = (logo) => {
    if (!logo) return null;
    try {
        return new URL(logo, window.location.origin).href;
    } catch {
        return null;
    }
};

/**
 * @param {Object} args
 * @param {Object} args.sale - Sale record returned by POST /sales
 * @param {Array}  args.items - Cart lines [{name, quantity, price}]
 * @param {Array}  args.payments - [{method, amount}] tendered
 * @param {Object} args.store - Store info from GET /settings/store
 * @param {string} args.cashierName
 * @param {string} [args.customerName]
 * @param {Function} args.formatPrice
 * @returns {string} HTML document
 */
export const buildReceiptHtml = ({ sale, items, payments, store = {}, cashierName, customerName, formatPrice }) => {
    const money = (v) => escapeHtml(formatPrice(Number(v) || 0));
    // Configured logo first; fall back to the bundled brand mark if it's missing or fails to load.
    const fallbackLogo = resolveLogoUrl('/logo.svg');
    const logoUrl = resolveLogoUrl(store.receipt_logo) || fallbackLogo;
    const date = new Date(sale.sale_date || sale.created_at || Date.now());
    const discount = Number(sale.discount_amount) || 0;

    const itemRows = items.map((item) => {
        const qty = Number(item.quantity) || 0;
        const price = Number(item.price) || 0;
        return `
          <div class="line-name">${escapeHtml(item.name)}</div>
          <div class="row"><span>${qty} x ${money(price)}</span><span>${money(qty * price)}</span></div>`;
    }).join('');

    const paymentRows = payments.map((p) => `
        <div class="row"><span>${escapeHtml(PAYMENT_LABELS[p.method] || p.method)}</span><span>${money(p.amount)}</span></div>`
    ).join('');

    return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>Receipt ${escapeHtml(sale.invoice_number)}</title>
<style>
  @page { size: 80mm auto; margin: 0; }
  * { box-sizing: border-box; }
  body { width: 72mm; margin: 0 auto; padding: 4mm 0; font: 12px/1.35 'Courier New', monospace; color: #000; }
  .center { text-align: center; }
  .logo { max-width: 40mm; max-height: 20mm; display: block; margin: 0 auto 4px; }
  .store { font-size: 15px; font-weight: bold; }
  .muted { font-size: 11px; }
  .divider { border-top: 1px dashed #000; margin: 6px 0; }
  .row { display: flex; justify-content: space-between; gap: 8px; }
  .line-name { margin-top: 4px; word-break: break-word; }
  .total { font-size: 15px; font-weight: bold; margin-top: 2px; }
  .invoice { font-size: 14px; font-weight: bold; letter-spacing: 1px; }
  .footer { margin-top: 8px; white-space: pre-line; }
</style>
</head>
<body>
  <div class="center">
    ${logoUrl ? `<img class="logo" src="${escapeHtml(logoUrl)}" data-fallback="${escapeHtml(fallbackLogo || '')}" onerror="if(this.dataset.fallback&&this.src!==this.dataset.fallback){this.src=this.dataset.fallback}else{this.remove()}" alt="">` : ''}
    <div class="store">${escapeHtml(store.store_name || 'POS Lanka')}</div>
    ${store.store_address ? `<div class="muted">${escapeHtml(store.store_address)}</div>` : ''}
    ${store.store_phone ? `<div class="muted">Tel: ${escapeHtml(store.store_phone)}</div>` : ''}
    ${store.tax_number ? `<div class="muted">VAT Reg: ${escapeHtml(store.tax_number)}</div>` : ''}
  </div>
  <div class="divider"></div>
  <div class="center invoice">${escapeHtml(sale.invoice_number)}</div>
  <div class="row muted"><span>${escapeHtml(date.toLocaleDateString('en-GB'))}</span><span>${escapeHtml(date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }))}</span></div>
  <div class="muted">Cashier: ${escapeHtml(cashierName)}</div>
  ${customerName ? `<div class="muted">Customer: ${escapeHtml(customerName)}</div>` : ''}
  <div class="divider"></div>
  ${itemRows}
  <div class="divider"></div>
  <div class="row"><span>Subtotal</span><span>${money(sale.subtotal)}</span></div>
  ${discount > 0 ? `<div class="row"><span>Discount</span><span>-${money(discount)}</span></div>` : ''}
  <div class="row"><span>Tax</span><span>${money(sale.tax_amount)}</span></div>
  <div class="row total"><span>TOTAL</span><span>${money(sale.total_amount)}</span></div>
  <div class="divider"></div>
  ${paymentRows}
  ${Number(sale.change_amount) > 0 ? `<div class="row"><span>Change</span><span>${money(sale.change_amount)}</span></div>` : ''}
  ${Number(sale.amount_due) > 0 ? `<div class="row"><span>Balance due</span><span>${money(sale.amount_due)}</span></div>` : ''}
  <div class="divider"></div>
  <div class="center footer">${escapeHtml(store.receipt_footer || 'Thank you for your purchase!')}</div>
</body>
</html>`;
};

/**
 * Prints an HTML document via a hidden iframe.
 * @param {string} html
 */
export const printHtml = (html) => {
    const iframe = document.createElement('iframe');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
    iframe.onload = () => {
        const win = iframe.contentWindow;
        const cleanup = () => setTimeout(() => iframe.remove(), 500);
        win.addEventListener('afterprint', cleanup);
        win.focus();
        win.print();
        // Fallback for browsers that don't fire afterprint.
        setTimeout(cleanup, 60000);
    };
    iframe.srcdoc = html;
    document.body.appendChild(iframe);
};
