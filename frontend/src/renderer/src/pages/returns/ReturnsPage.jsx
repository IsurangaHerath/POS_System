/**
 * Returns Page
 *
 * Lists returns/refunds and processes new ones: find the invoice, choose
 * items and quantities, pick the refund method. Prices and limits are
 * enforced by the server (returnController.createReturn).
 */

import React, { useCallback, useEffect, useState } from 'react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useCurrency } from '../../context/CurrencyContext';
import Modal from '../../components/common/Modal';
import Pagination from '../../components/common/Pagination';
import {
    PageHeader, Spinner, EmptyState, Icon, ICONS,
    apiErrorMessage, formatDateTime, PAYMENT_METHOD_LABELS
} from '../../components/common/ui';

const REFUND_METHODS = ['cash', 'card', 'bank_transfer', 'qr', 'store_credit'];

const ReturnsPage = () => {
    const { hasPermission } = useAuth();
    const { success, error } = useToast();
    const { formatPrice } = useCurrency();
    const canCreate = hasPermission('create_returns');

    // List
    const [returns, setReturns] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [filters, setFilters] = useState({ startDate: '', endDate: '' });
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [detail, setDetail] = useState(null);

    // New return
    const [showNew, setShowNew] = useState(false);
    const [invoiceQuery, setInvoiceQuery] = useState('');
    const [matches, setMatches] = useState([]);
    const [sale, setSale] = useState(null);
    const [returnedQty, setReturnedQty] = useState({});
    const [quantities, setQuantities] = useState({});
    const [refundMethod, setRefundMethod] = useState('cash');
    const [notes, setNotes] = useState('');
    const [isSearching, setIsSearching] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);

    const load = useCallback(async () => {
        setIsLoading(true);
        try {
            const params = { page, limit: 20 };
            if (filters.startDate) params.startDate = filters.startDate;
            if (filters.endDate) params.endDate = filters.endDate;
            const res = await api.get('/returns', { params });
            setReturns(res.data.data || []);
            setTotalPages(res.data.pagination?.totalPages || 1);
        } catch (err) {
            error(apiErrorMessage(err, 'Failed to load returns'));
        } finally {
            setIsLoading(false);
        }
    }, [page, filters, error]);

    useEffect(() => { load(); }, [load]);

    const resetNew = () => {
        setInvoiceQuery('');
        setMatches([]);
        setSale(null);
        setReturnedQty({});
        setQuantities({});
        setRefundMethod('cash');
        setNotes('');
    };

    const searchInvoice = async (e) => {
        e?.preventDefault();
        const q = invoiceQuery.trim();
        if (!q) return;
        setIsSearching(true);
        try {
            const res = await api.get('/sales', { params: { invoice: q, limit: 10 } });
            const found = res.data.data || [];
            setMatches(found);
            if (found.length === 1) selectSale(found[0]);
            if (found.length === 0) error(`No sale matches "${q}"`);
        } catch (err) {
            error(apiErrorMessage(err, 'Search failed'));
        } finally {
            setIsSearching(false);
        }
    };

    const selectSale = async (s) => {
        try {
            const [saleRes, prevRes] = await Promise.all([
                api.get(`/sales/${s.id}`),
                api.get('/returns', { params: { sale_id: s.id, limit: 100 } })
            ]);
            const full = saleRes.data.data;
            // Work out how much of each product was already returned.
            const previous = (prevRes.data.data || []).filter((r) => r.status === 'completed');
            const details = await Promise.all(previous.map((r) => api.get(`/returns/${r.id}`).then((x) => x.data.data)));
            const already = {};
            details.forEach((r) => (r.items || []).forEach((it) => {
                already[it.product_id] = (already[it.product_id] || 0) + Number(it.quantity);
            }));
            setSale(full);
            setReturnedQty(already);
            setQuantities({});
            setMatches([]);
            setRefundMethod(full.customer_id && Number(full.amount_due) > 0 ? 'store_credit' : 'cash');
        } catch (err) {
            error(apiErrorMessage(err, 'Failed to load sale'));
        }
    };

    const items = sale?.items || [];
    const remaining = (item) => Math.max(0, Number(item.quantity) - (returnedQty[item.product_id] || 0));
    const lineRefund = (item) => {
        const qty = Number(quantities[item.product_id]) || 0;
        const sold = Number(item.quantity) || 1;
        return ((Number(item.subtotal) || 0) / sold) * qty + ((Number(item.tax_amount) || 0) / sold) * qty;
    };
    const selected = items.filter((it) => (Number(quantities[it.product_id]) || 0) > 0);
    const refundTotal = selected.reduce((sum, it) => sum + lineRefund(it), 0);
    const isFull = items.length > 0 && items.every((it) => (Number(quantities[it.product_id]) || 0) === remaining(it) && remaining(it) === Number(it.quantity));

    const setQty = (item, value) => {
        const max = remaining(item);
        const qty = Math.max(0, Math.min(max, parseInt(value, 10) || 0));
        setQuantities((q) => ({ ...q, [item.product_id]: qty }));
    };

    const returnAll = () => {
        const all = {};
        items.forEach((it) => { all[it.product_id] = remaining(it); });
        setQuantities(all);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (selected.length === 0) { error('Choose at least one item to return'); return; }
        setIsSubmitting(true);
        try {
            const res = await api.post('/returns', {
                sale_id: sale.id,
                return_type: isFull ? 'full' : 'partial',
                refund_method: refundMethod,
                items: selected.map((it) => ({ product_id: it.product_id, quantity: Number(quantities[it.product_id]) })),
                notes: notes || null
            });
            const created = res.data.data;
            success(`Return ${created.return_number} processed — refund ${formatPrice(created.refund_amount)}`);
            setShowNew(false);
            resetNew();
            setPage(1);
            load();
        } catch (err) {
            error(apiErrorMessage(err, 'Failed to process return'));
        } finally {
            setIsSubmitting(false);
        }
    };

    const openDetail = async (r) => {
        try {
            const res = await api.get(`/returns/${r.id}`);
            setDetail(res.data.data);
        } catch (err) {
            error(apiErrorMessage(err, 'Failed to load return'));
        }
    };

    return (
        <div className="space-y-6">
            <PageHeader title="Returns" subtitle="Refunds and returned stock">
                {canCreate && (
                    <button onClick={() => { resetNew(); setShowNew(true); }} className="btn btn-primary gap-2">
                        <Icon d={ICONS.plus} /> New return
                    </button>
                )}
            </PageHeader>

            <div className="card p-4 flex flex-wrap gap-3 items-end">
                <div>
                    <label htmlFor="ret-from" className="form-label">From</label>
                    <input id="ret-from" type="date" value={filters.startDate} onChange={(e) => { setFilters((f) => ({ ...f, startDate: e.target.value })); setPage(1); }} className="form-input" />
                </div>
                <div>
                    <label htmlFor="ret-to" className="form-label">To</label>
                    <input id="ret-to" type="date" value={filters.endDate} onChange={(e) => { setFilters((f) => ({ ...f, endDate: e.target.value })); setPage(1); }} className="form-input" />
                </div>
                {(filters.startDate || filters.endDate) && (
                    <button onClick={() => { setFilters({ startDate: '', endDate: '' }); setPage(1); }} className="btn btn-secondary">Clear</button>
                )}
            </div>

            {isLoading ? (
                <Spinner />
            ) : returns.length === 0 ? (
                <EmptyState title="No returns" hint="Processed returns will appear here." />
            ) : (
                <div className="card overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="table">
                            <thead>
                                <tr>
                                    <th>Return no.</th><th>Invoice</th><th>Date</th><th>Processed by</th>
                                    <th>Type</th><th>Refund</th><th className="text-right">Amount</th><th />
                                </tr>
                            </thead>
                            <tbody>
                                {returns.map((r) => (
                                    <tr key={r.id}>
                                        <td className="font-medium">{r.return_number}</td>
                                        <td>{r.sale_invoice || '—'}</td>
                                        <td className="whitespace-nowrap">{formatDateTime(r.created_at)}</td>
                                        <td>{r.cashier_name || '—'}</td>
                                        <td><span className={`badge ${r.return_type === 'full' ? 'badge-danger' : 'badge-warning'} capitalize`}>{r.return_type}</span></td>
                                        <td>{PAYMENT_METHOD_LABELS[r.refund_method] || r.refund_method}</td>
                                        <td className="text-right tabular-nums font-semibold">{formatPrice(r.refund_amount)}</td>
                                        <td className="text-right"><button onClick={() => openDetail(r)} className="btn btn-secondary btn-sm">View</button></td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    {totalPages > 1 && (
                        <div className="p-4"><Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} /></div>
                    )}
                </div>
            )}

            {/* New return */}
            <Modal isOpen={showNew} onClose={() => setShowNew(false)} title="New return" size="full">
                <div className="p-5 space-y-4">
                    <form onSubmit={searchInvoice} className="flex gap-2">
                        <input
                            type="text"
                            aria-label="Invoice number"
                            placeholder="Scan or type the invoice number (e.g. INV20261203…)"
                            value={invoiceQuery}
                            onChange={(e) => setInvoiceQuery(e.target.value)}
                            className="form-input flex-1 min-h-[48px]"
                            autoFocus
                        />
                        <button type="submit" disabled={isSearching} className="btn btn-primary min-h-[48px]">
                            {isSearching ? 'Searching…' : 'Find sale'}
                        </button>
                    </form>

                    {matches.length > 1 && (
                        <ul className="divide-y divide-gray-100 dark:divide-gray-700 border border-gray-200 dark:border-gray-700 rounded-lg">
                            {matches.map((m) => (
                                <li key={m.id}>
                                    <button onClick={() => selectSale(m)} className="w-full flex justify-between px-3 py-2 min-h-[44px] hover:bg-gray-50 dark:hover:bg-gray-700/50 text-left">
                                        <span><span className="font-medium">{m.invoice_number}</span> <span className="text-gray-500 text-sm">· {formatDateTime(m.sale_date)}</span></span>
                                        <span className="tabular-nums">{formatPrice(m.total_amount)}</span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}

                    {sale && (
                        <form onSubmit={handleSubmit} className="space-y-4">
                            <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm p-3 rounded-lg bg-gray-50 dark:bg-gray-700/50">
                                <span><span className="text-gray-500">Invoice</span> <strong>{sale.invoice_number}</strong></span>
                                <span><span className="text-gray-500">Date</span> {formatDateTime(sale.sale_date)}</span>
                                <span><span className="text-gray-500">Total</span> {formatPrice(sale.total_amount)}</span>
                                <span><span className="text-gray-500">Paid by</span> {PAYMENT_METHOD_LABELS[sale.payment_method] || sale.payment_method}</span>
                                {sale.customer_name && <span><span className="text-gray-500">Customer</span> {sale.customer_name}</span>}
                            </div>

                            {sale.status !== 'completed' ? (
                                <p className="p-3 rounded-lg bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300">
                                    This sale is {sale.status} and can't be returned.
                                </p>
                            ) : (
                                <>
                                    <div className="overflow-x-auto">
                                        <table className="table">
                                            <thead>
                                                <tr>
                                                    <th>Item</th><th className="text-right">Sold</th><th className="text-right">Already returned</th>
                                                    <th className="text-center">Return qty</th><th className="text-right">Refund</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {items.map((it) => {
                                                    const max = remaining(it);
                                                    return (
                                                        <tr key={it.id || it.product_id} className={max === 0 ? 'opacity-50' : ''}>
                                                            <td>
                                                                <p className="font-medium">{it.product_name}</p>
                                                                <p className="text-xs text-gray-500">{formatPrice(it.unit_price)} each</p>
                                                            </td>
                                                            <td className="text-right tabular-nums">{it.quantity}</td>
                                                            <td className="text-right tabular-nums">{returnedQty[it.product_id] || 0}</td>
                                                            <td className="text-center">
                                                                <input
                                                                    type="number"
                                                                    inputMode="numeric"
                                                                    min="0"
                                                                    max={max}
                                                                    disabled={max === 0}
                                                                    aria-label={`Quantity of ${it.product_name} to return`}
                                                                    value={quantities[it.product_id] ?? ''}
                                                                    onChange={(e) => setQty(it, e.target.value)}
                                                                    className="form-input w-24 text-center mx-auto tabular-nums"
                                                                    placeholder="0"
                                                                />
                                                            </td>
                                                            <td className="text-right tabular-nums">{formatPrice(lineRefund(it))}</td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                    <button type="button" onClick={returnAll} className="text-sm font-medium text-primary-600 hover:text-primary-700">
                                        Return everything still returnable
                                    </button>

                                    <div>
                                        <p className="form-label">Refund method</p>
                                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2" role="radiogroup" aria-label="Refund method">
                                            {REFUND_METHODS.map((m) => (
                                                <button
                                                    type="button"
                                                    key={m}
                                                    role="radio"
                                                    aria-checked={refundMethod === m}
                                                    onClick={() => setRefundMethod(m)}
                                                    className={`min-h-[44px] rounded-lg border-2 text-sm font-medium ${refundMethod === m
                                                        ? 'border-primary-600 bg-primary-50 text-primary-700 dark:bg-primary-900/30 dark:text-primary-300'
                                                        : 'border-gray-200 dark:border-gray-700'}`}
                                                >
                                                    {PAYMENT_METHOD_LABELS[m]}
                                                </button>
                                            ))}
                                        </div>
                                        {refundMethod === 'cash' && (
                                            <p className="text-xs text-gray-500 mt-1">Cash refunds are taken out of your open cash register shift.</p>
                                        )}
                                    </div>

                                    <div>
                                        <label htmlFor="ret-notes" className="form-label">Reason</label>
                                        <input id="ret-notes" value={notes} onChange={(e) => setNotes(e.target.value)} className="form-input" placeholder="e.g. damaged, wrong size" />
                                    </div>

                                    <div className="flex items-center justify-between gap-4 pt-2 border-t border-gray-200 dark:border-gray-700">
                                        <div>
                                            <p className="text-sm text-gray-500">Refund (incl. tax)</p>
                                            <p className="text-3xl font-bold tabular-nums">{formatPrice(refundTotal)}</p>
                                        </div>
                                        <button type="submit" disabled={isSubmitting || selected.length === 0} className="btn btn-danger min-h-[52px] px-8 text-lg">
                                            {isSubmitting ? 'Processing…' : 'Process return'}
                                        </button>
                                    </div>
                                </>
                            )}
                        </form>
                    )}
                </div>
            </Modal>

            {/* Detail */}
            <Modal isOpen={!!detail} onClose={() => setDetail(null)} title={detail ? `Return ${detail.return_number}` : ''} size="lg">
                {detail && (
                    <div className="p-5 space-y-4">
                        <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
                            <dt className="text-gray-500">Invoice</dt><dd>{detail.sale_invoice || detail.invoice_number || '—'}</dd>
                            <dt className="text-gray-500">Date</dt><dd>{formatDateTime(detail.created_at)}</dd>
                            <dt className="text-gray-500">Refund method</dt><dd>{PAYMENT_METHOD_LABELS[detail.refund_method] || detail.refund_method}</dd>
                            {detail.notes && (<><dt className="text-gray-500">Reason</dt><dd>{detail.notes}</dd></>)}
                        </dl>
                        <table className="table">
                            <thead><tr><th>Item</th><th className="text-right">Qty</th><th className="text-right">Amount</th></tr></thead>
                            <tbody>
                                {(detail.items || []).map((it) => (
                                    <tr key={it.id}>
                                        <td>{it.product_name}</td>
                                        <td className="text-right tabular-nums">{it.quantity}</td>
                                        <td className="text-right tabular-nums">{formatPrice(it.subtotal)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        <dl className="text-sm space-y-1">
                            <div className="flex justify-between"><dt>Subtotal</dt><dd className="tabular-nums">{formatPrice(detail.subtotal)}</dd></div>
                            <div className="flex justify-between"><dt>Tax</dt><dd className="tabular-nums">{formatPrice(detail.tax_amount)}</dd></div>
                            <div className="flex justify-between font-bold text-base"><dt>Refunded</dt><dd className="tabular-nums">{formatPrice(detail.refund_amount)}</dd></div>
                        </dl>
                    </div>
                )}
            </Modal>
        </div>
    );
};

export default ReturnsPage;
