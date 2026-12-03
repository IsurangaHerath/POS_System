/**
 * Cash Register Page
 *
 * Open a shift with a float, watch the drawer during the shift, close it with
 * a denomination count, see over/short, print a shift (Z) report, and review
 * past shifts.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useCurrency } from '../../context/CurrencyContext';
import Modal from '../../components/common/Modal';
import Pagination from '../../components/common/Pagination';
import {
    PageHeader, Spinner, StatCard, Icon, ICONS, EmptyState,
    apiErrorMessage, formatDateTime
} from '../../components/common/ui';
import { escapeHtml, printHtml } from '../pos/receipt';

// Sri Lankan notes and coins for the closing count.
const DENOMINATIONS = [5000, 2000, 1000, 500, 100, 50, 20, 10, 5, 2, 1];

const ENTRY_LABELS = {
    sale: 'Cash sale',
    refund: 'Refund',
    expense: 'Expense',
    withdrawal: 'Cash out',
    addition: 'Cash in'
};
const OUTFLOW = new Set(['refund', 'expense', 'withdrawal']);

const summarise = (register) => {
    const totals = { sale: 0, refund: 0, expense: 0, withdrawal: 0, addition: 0 };
    (register?.entries || []).forEach((e) => {
        totals[e.entry_type] = (totals[e.entry_type] || 0) + (Number(e.amount) || 0);
    });
    return totals;
};

const CashRegisterPage = () => {
    const { user, hasPermission } = useAuth();
    const { success, error } = useToast();
    const { formatPrice } = useCurrency();

    const canOpen = hasPermission('open_cash_register');
    const canClose = hasPermission('close_cash_register');
    const canViewAll = hasPermission('view_cash_register');

    const [current, setCurrent] = useState(null);
    const [isLoading, setIsLoading] = useState(true);
    const [openingCash, setOpeningCash] = useState('');
    const [openNotes, setOpenNotes] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);

    // Closing
    const [showClose, setShowClose] = useState(false);
    const [counts, setCounts] = useState({});
    const [manualTotal, setManualTotal] = useState('');
    const [closeNotes, setCloseNotes] = useState('');

    // History
    const [history, setHistory] = useState([]);
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [detail, setDetail] = useState(null);

    const loadCurrent = useCallback(async () => {
        try {
            const res = await api.get('/cash-registers/current');
            setCurrent(res.data.data || null);
        } catch (err) {
            error(apiErrorMessage(err, 'Failed to load the cash register'));
        } finally {
            setIsLoading(false);
        }
    }, [error]);

    const loadHistory = useCallback(async () => {
        try {
            const params = { page, limit: 10 };
            if (!canViewAll && user?.id) params.cashier_id = user.id;
            const res = await api.get('/cash-registers', { params });
            setHistory(res.data.data || []);
            setTotalPages(res.data.pagination?.totalPages || 1);
        } catch (err) {
            console.error('Failed to load shift history:', err);
        }
    }, [page, canViewAll, user?.id]);

    useEffect(() => { loadCurrent(); }, [loadCurrent]);
    useEffect(() => { loadHistory(); }, [loadHistory]);

    const totals = useMemo(() => summarise(current), [current]);
    const expected = Number(current?.expected_cash) || 0;

    const countedFromNotes = DENOMINATIONS.reduce((sum, d) => sum + d * (parseInt(counts[d], 10) || 0), 0);
    const hasNoteCount = DENOMINATIONS.some((d) => parseInt(counts[d], 10) > 0);
    const counted = hasNoteCount ? countedFromNotes : (parseFloat(manualTotal) || 0);
    const variance = counted - expected;

    const handleOpen = async (e) => {
        e.preventDefault();
        setIsSubmitting(true);
        try {
            await api.post('/cash-registers/open', {
                opening_cash: parseFloat(openingCash) || 0,
                notes: openNotes || null
            });
            success('Shift opened');
            setOpeningCash('');
            setOpenNotes('');
            await loadCurrent();
            loadHistory();
        } catch (err) {
            error(apiErrorMessage(err, 'Failed to open shift'));
        } finally {
            setIsSubmitting(false);
        }
    };

    const printShiftReport = (register) => {
        const t = summarise(register);
        const money = (v) => escapeHtml(formatPrice(Number(v) || 0));
        const row = (label, value) => `<div class="row"><span>${escapeHtml(label)}</span><span>${value}</span></div>`;
        printHtml(`<!doctype html><html><head><meta charset="utf-8"><title>Shift report #${register.id}</title>
<style>
  @page { size: 80mm auto; margin: 0; }
  body { width: 72mm; margin: 0 auto; padding: 4mm 0; font: 12px/1.4 'Courier New', monospace; }
  h1 { font-size: 15px; text-align: center; margin: 0 0 4px; }
  .row { display: flex; justify-content: space-between; }
  .divider { border-top: 1px dashed #000; margin: 6px 0; }
  .bold { font-weight: bold; }
</style></head><body>
  <h1>SHIFT REPORT #${escapeHtml(register.id)}</h1>
  ${row('Cashier', escapeHtml(register.cashier_name || ''))}
  ${row('Opened', escapeHtml(formatDateTime(register.opening_time)))}
  ${row('Closed', escapeHtml(formatDateTime(register.closing_time)))}
  <div class="divider"></div>
  ${row('Opening float', money(register.opening_cash))}
  ${row('Cash sales', money(t.sale))}
  ${row('Cash in', money(t.addition))}
  ${row('Refunds', '-' + money(t.refund))}
  ${row('Expenses', '-' + money(t.expense))}
  ${row('Cash out', '-' + money(t.withdrawal))}
  <div class="divider"></div>
  <div class="bold">${row('Expected', money(register.expected_cash))}</div>
  <div class="bold">${row('Counted', money(register.actual_cash))}</div>
  <div class="bold">${row(Number(register.variance) >= 0 ? 'Over' : 'Short', money(Math.abs(Number(register.variance) || 0)))}</div>
  ${register.notes ? `<div class="divider"></div><div>${escapeHtml(register.notes)}</div>` : ''}
  <div class="divider"></div>
  <div>Signature: ____________________</div>
</body></html>`);
    };

    const handleClose = async (e) => {
        e.preventDefault();
        if (!hasNoteCount && manualTotal === '') {
            error('Enter the counted cash');
            return;
        }
        setIsSubmitting(true);
        try {
            const res = await api.post(`/cash-registers/${current.id}/close`, {
                actual_cash: Math.round(counted * 100) / 100,
                notes: closeNotes || null
            });
            const closed = res.data.data;
            const full = await api.get(`/cash-registers/${current.id}`).then((r) => r.data.data).catch(() => closed);
            success('Shift closed');
            setShowClose(false);
            setCounts({});
            setManualTotal('');
            setCloseNotes('');
            setCurrent(null);
            setDetail(full);
            loadHistory();
        } catch (err) {
            error(apiErrorMessage(err, 'Failed to close shift'));
        } finally {
            setIsSubmitting(false);
        }
    };

    const openDetail = async (register) => {
        try {
            const res = await api.get(`/cash-registers/${register.id}`);
            setDetail(res.data.data);
        } catch (err) {
            error(apiErrorMessage(err, 'Failed to load shift'));
        }
    };

    const varianceTone = (v) => (Math.abs(v) < 0.005 ? 'positive' : v > 0 ? 'warning' : 'negative');
    const varianceLabel = (v) => (Math.abs(v) < 0.005 ? 'Balanced' : v > 0 ? `Over ${formatPrice(v)}` : `Short ${formatPrice(-v)}`);

    if (isLoading) return <Spinner />;

    return (
        <div className="space-y-6">
            <PageHeader
                title="Cash Register"
                subtitle={current ? `Shift #${current.id} open since ${formatDateTime(current.opening_time)}` : 'No shift open'}
            >
                {current && canClose && (
                    <button onClick={() => setShowClose(true)} className="btn btn-danger">
                        Close shift
                    </button>
                )}
            </PageHeader>

            {!current ? (
                canOpen ? (
                    <form onSubmit={handleOpen} className="card p-6 max-w-lg space-y-4">
                        <div className="flex items-center gap-3">
                            <div className="w-12 h-12 rounded-full bg-green-100 dark:bg-green-900/30 text-green-600 flex items-center justify-center">
                                <Icon d={ICONS.cash} className="w-6 h-6" />
                            </div>
                            <div>
                                <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Open a shift</h2>
                                <p className="text-sm text-gray-500">Count the float in the drawer before you start selling.</p>
                            </div>
                        </div>
                        <div>
                            <label htmlFor="opening-cash" className="form-label">Opening float</label>
                            <input
                                id="opening-cash"
                                type="number"
                                inputMode="decimal"
                                min="0"
                                step="0.01"
                                value={openingCash}
                                onChange={(e) => setOpeningCash(e.target.value)}
                                className="form-input text-xl min-h-[52px] tabular-nums"
                                placeholder="0.00"
                                autoFocus
                            />
                        </div>
                        <div>
                            <label htmlFor="open-notes" className="form-label">Notes (optional)</label>
                            <input id="open-notes" type="text" value={openNotes} onChange={(e) => setOpenNotes(e.target.value)} className="form-input" />
                        </div>
                        <button type="submit" disabled={isSubmitting} className="btn btn-success w-full min-h-[48px]">
                            {isSubmitting ? 'Opening…' : 'Open shift'}
                        </button>
                    </form>
                ) : (
                    <EmptyState title="No shift open" hint="Your role can't open a cash register." />
                )
            ) : (
                <>
                    <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                        <StatCard label="Opening float" value={formatPrice(current.opening_cash)} />
                        <StatCard label="Cash sales" value={formatPrice(totals.sale)} tone="positive" />
                        <StatCard label="Refunds" value={formatPrice(totals.refund)} tone={totals.refund > 0 ? 'negative' : 'default'} />
                        <StatCard label="Expenses" value={formatPrice(totals.expense)} tone={totals.expense > 0 ? 'negative' : 'default'} />
                        <StatCard label="Expected in drawer" value={formatPrice(expected)} hint="Float + cash in − cash out" />
                    </div>

                    <div className="card overflow-hidden">
                        <div className="card-header">
                            <h2 className="font-semibold text-gray-900 dark:text-white">Drawer movements this shift</h2>
                        </div>
                        {(current.entries || []).length === 0 ? (
                            <p className="p-6 text-center text-gray-500">No cash movements yet</p>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="table">
                                    <thead>
                                        <tr><th>Time</th><th>Type</th><th>Note</th><th className="text-right">Amount</th></tr>
                                    </thead>
                                    <tbody>
                                        {current.entries.map((entry) => (
                                            <tr key={entry.id}>
                                                <td className="whitespace-nowrap">{formatDateTime(entry.created_at)}</td>
                                                <td>{ENTRY_LABELS[entry.entry_type] || entry.entry_type}</td>
                                                <td className="text-gray-500">{entry.notes || '—'}</td>
                                                <td className={`text-right tabular-nums font-medium ${OUTFLOW.has(entry.entry_type) ? 'text-red-600' : 'text-green-600'}`}>
                                                    {OUTFLOW.has(entry.entry_type) ? '−' : '+'}{formatPrice(entry.amount)}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </>
            )}

            {/* History */}
            <div className="card overflow-hidden">
                <div className="card-header">
                    <h2 className="font-semibold text-gray-900 dark:text-white">{canViewAll ? 'Shift history' : 'My shifts'}</h2>
                </div>
                {history.length === 0 ? (
                    <p className="p-6 text-center text-gray-500">No shifts yet</p>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="table">
                            <thead>
                                <tr>
                                    <th>#</th><th>Cashier</th><th>Opened</th><th>Closed</th>
                                    <th className="text-right">Expected</th><th className="text-right">Counted</th>
                                    <th className="text-right">Over / short</th><th />
                                </tr>
                            </thead>
                            <tbody>
                                {history.map((r) => {
                                    const v = Number(r.variance) || 0;
                                    return (
                                        <tr key={r.id}>
                                            <td>{r.id}</td>
                                            <td>{r.cashier_name || '—'}</td>
                                            <td className="whitespace-nowrap">{formatDateTime(r.opening_time)}</td>
                                            <td className="whitespace-nowrap">
                                                {r.status === 'open' ? <span className="badge badge-success">Open</span> : formatDateTime(r.closing_time)}
                                            </td>
                                            <td className="text-right tabular-nums">{r.status === 'open' ? '—' : formatPrice(r.expected_cash)}</td>
                                            <td className="text-right tabular-nums">{r.status === 'open' ? '—' : formatPrice(r.actual_cash)}</td>
                                            <td className={`text-right tabular-nums font-medium ${r.status === 'open' ? '' : Math.abs(v) < 0.005 ? 'text-green-600' : v > 0 ? 'text-amber-600' : 'text-red-600'}`}>
                                                {r.status === 'open' ? '—' : varianceLabel(v)}
                                            </td>
                                            <td className="text-right">
                                                <button onClick={() => openDetail(r)} className="btn btn-secondary btn-sm">View</button>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
                {totalPages > 1 && (
                    <div className="p-4"><Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} /></div>
                )}
            </div>

            {/* Close shift */}
            <Modal isOpen={showClose} onClose={() => setShowClose(false)} title="Close shift" size="lg">
                <form onSubmit={handleClose} className="p-5 space-y-4">
                    <p className="text-sm text-gray-600 dark:text-gray-400">
                        Count the drawer. Enter the number of each note and coin, or type the total.
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {DENOMINATIONS.map((d) => (
                            <label key={d} className="flex items-center gap-2 p-2 rounded-lg bg-gray-50 dark:bg-gray-700/50">
                                <span className="w-14 text-right font-semibold tabular-nums">{d.toLocaleString('en-LK')}</span>
                                <span className="text-gray-400">×</span>
                                <input
                                    type="number"
                                    inputMode="numeric"
                                    min="0"
                                    aria-label={`Number of ${d} notes or coins`}
                                    value={counts[d] ?? ''}
                                    onChange={(e) => setCounts((c) => ({ ...c, [d]: e.target.value }))}
                                    className="form-input min-h-[40px] w-full tabular-nums"
                                    placeholder="0"
                                />
                            </label>
                        ))}
                    </div>
                    {!hasNoteCount && (
                        <div>
                            <label htmlFor="manual-total" className="form-label">Or counted total</label>
                            <input
                                id="manual-total"
                                type="number"
                                inputMode="decimal"
                                min="0"
                                step="0.01"
                                value={manualTotal}
                                onChange={(e) => setManualTotal(e.target.value)}
                                className="form-input text-lg tabular-nums"
                                placeholder="0.00"
                            />
                        </div>
                    )}

                    <div className="grid grid-cols-3 gap-3">
                        <StatCard label="Expected" value={formatPrice(expected)} />
                        <StatCard label="Counted" value={formatPrice(counted)} />
                        <StatCard label="Over / short" value={varianceLabel(variance)} tone={varianceTone(variance)} />
                    </div>

                    <div>
                        <label htmlFor="close-notes" className="form-label">
                            Notes {Math.abs(variance) >= 0.005 && <span className="text-amber-600">(explain the difference)</span>}
                        </label>
                        <textarea id="close-notes" rows={2} value={closeNotes} onChange={(e) => setCloseNotes(e.target.value)} className="form-input" />
                    </div>

                    <div className="flex gap-3">
                        <button type="button" onClick={() => setShowClose(false)} className="flex-1 btn btn-secondary">Cancel</button>
                        <button type="submit" disabled={isSubmitting} className="flex-1 btn btn-danger">
                            {isSubmitting ? 'Closing…' : 'Close shift'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Shift detail / Z report */}
            <Modal isOpen={!!detail} onClose={() => setDetail(null)} title={detail ? `Shift #${detail.id}` : ''} size="lg">
                {detail && (() => {
                    const t = summarise(detail);
                    const v = Number(detail.variance) || 0;
                    const isClosed = detail.status !== 'open';
                    return (
                        <div className="p-5 space-y-4">
                            <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
                                <dt className="text-gray-500">Cashier</dt><dd>{detail.cashier_name || '—'}</dd>
                                <dt className="text-gray-500">Opened</dt><dd>{formatDateTime(detail.opening_time)}</dd>
                                <dt className="text-gray-500">Closed</dt><dd>{isClosed ? formatDateTime(detail.closing_time) : 'Still open'}</dd>
                            </dl>
                            <dl className="text-sm divide-y divide-gray-100 dark:divide-gray-700">
                                {[
                                    ['Opening float', detail.opening_cash],
                                    ['Cash sales', t.sale],
                                    ['Cash in', t.addition],
                                    ['Refunds', -t.refund],
                                    ['Expenses', -t.expense],
                                    ['Cash out', -t.withdrawal]
                                ].map(([label, value]) => (
                                    <div key={label} className="flex justify-between py-1.5">
                                        <dt>{label}</dt><dd className="tabular-nums">{formatPrice(value)}</dd>
                                    </div>
                                ))}
                                {isClosed && (
                                    <>
                                        <div className="flex justify-between py-1.5 font-semibold"><dt>Expected</dt><dd className="tabular-nums">{formatPrice(detail.expected_cash)}</dd></div>
                                        <div className="flex justify-between py-1.5 font-semibold"><dt>Counted</dt><dd className="tabular-nums">{formatPrice(detail.actual_cash)}</dd></div>
                                        <div className={`flex justify-between py-1.5 font-bold ${Math.abs(v) < 0.005 ? 'text-green-600' : v > 0 ? 'text-amber-600' : 'text-red-600'}`}>
                                            <dt>Over / short</dt><dd className="tabular-nums">{varianceLabel(v)}</dd>
                                        </div>
                                    </>
                                )}
                            </dl>
                            {detail.notes && <p className="text-sm text-gray-600 dark:text-gray-400">Notes: {detail.notes}</p>}
                            {isClosed && (
                                <button onClick={() => printShiftReport(detail)} className="btn btn-secondary w-full gap-2">
                                    <Icon d={ICONS.print} className="w-4 h-4" /> Print shift report
                                </button>
                            )}
                        </div>
                    );
                })()}
            </Modal>
        </div>
    );
};

export default CashRegisterPage;
