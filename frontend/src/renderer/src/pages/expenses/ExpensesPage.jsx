/**
 * Expenses Page
 *
 * Record and review shop expenses by category and date. Cash expenses are
 * also taken out of the user's open cash register shift (server-side).
 */

import React, { useCallback, useEffect, useState } from 'react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useCurrency } from '../../context/CurrencyContext';
import Modal from '../../components/common/Modal';
import Pagination from '../../components/common/Pagination';
import {
    PageHeader, Spinner, EmptyState, StatCard, Icon, ICONS, IconButton,
    apiErrorMessage, formatDate, todayISO, PAYMENT_METHOD_LABELS
} from '../../components/common/ui';

const METHODS = ['cash', 'card', 'bank_transfer', 'qr'];
const monthStartISO = () => `${todayISO().slice(0, 8)}01`;

const ExpensesPage = () => {
    const { hasPermission } = useAuth();
    const { success, error } = useToast();
    const { formatPrice } = useCurrency();
    const canManage = hasPermission('manage_expenses');

    const [expenses, setExpenses] = useState([]);
    const [categories, setCategories] = useState([]);
    const [totalAmount, setTotalAmount] = useState(0);
    const [totalCount, setTotalCount] = useState(0);
    const [isLoading, setIsLoading] = useState(true);
    const [filters, setFilters] = useState({ startDate: monthStartISO(), endDate: todayISO(), category_id: '' });
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);

    const [editing, setEditing] = useState(null); // null | 'new' | expense
    const [form, setForm] = useState({});
    const [newCategory, setNewCategory] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);

    const loadCategories = useCallback(async () => {
        try {
            const res = await api.get('/expenses/categories');
            setCategories(res.data.data || []);
        } catch (err) {
            console.error('Failed to load expense categories:', err);
        }
    }, []);

    const load = useCallback(async () => {
        setIsLoading(true);
        try {
            const params = { page, limit: 20 };
            Object.entries(filters).forEach(([k, v]) => { if (v) params[k] = v; });
            const res = await api.get('/expenses', { params });
            setExpenses(res.data.data || []);
            setTotalAmount(Number(res.data.summary?.total_amount) || 0);
            setTotalCount(res.data.pagination?.total || 0);
            setTotalPages(res.data.pagination?.totalPages || 1);
        } catch (err) {
            error(apiErrorMessage(err, 'Failed to load expenses'));
        } finally {
            setIsLoading(false);
        }
    }, [page, filters, error]);

    useEffect(() => { loadCategories(); }, [loadCategories]);
    useEffect(() => { load(); }, [load]);

    const setFilter = (key, value) => {
        setFilters((f) => ({ ...f, [key]: value }));
        setPage(1);
    };

    const openForm = (expense) => {
        setEditing(expense || 'new');
        setNewCategory('');
        setForm(expense ? {
            expense_date: String(expense.expense_date).slice(0, 10),
            category_id: expense.category_id ?? '',
            amount: expense.amount,
            payment_method: expense.payment_method || 'cash',
            description: expense.description || '',
            reference: expense.reference || ''
        } : {
            expense_date: todayISO(),
            category_id: '',
            amount: '',
            payment_method: 'cash',
            description: '',
            reference: ''
        });
    };

    const handleAddCategory = async () => {
        const name = newCategory.trim();
        if (!name) return;
        try {
            const res = await api.post('/expenses/categories', { name });
            await loadCategories();
            setForm((f) => ({ ...f, category_id: res.data.data.id }));
            setNewCategory('');
            success('Category added');
        } catch (err) {
            error(apiErrorMessage(err, 'Failed to add category'));
        }
    };

    const handleSave = async (e) => {
        e.preventDefault();
        const amount = parseFloat(form.amount);
        if (!amount || amount <= 0) { error('Enter a valid amount'); return; }
        setIsSubmitting(true);
        const body = {
            expense_date: form.expense_date,
            category_id: form.category_id || null,
            amount,
            payment_method: form.payment_method,
            description: form.description || null,
            reference: form.reference || null
        };
        try {
            if (editing === 'new') {
                await api.post('/expenses', body);
                success('Expense recorded');
            } else {
                await api.put(`/expenses/${editing.id}`, body);
                success('Expense updated');
            }
            setEditing(null);
            load();
        } catch (err) {
            error(apiErrorMessage(err, 'Failed to save expense'));
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleDelete = async (expense) => {
        if (!window.confirm(`Delete this ${formatPrice(expense.amount)} expense?`)) return;
        try {
            await api.delete(`/expenses/${expense.id}`);
            success('Expense deleted');
            load();
        } catch (err) {
            error(apiErrorMessage(err, 'Failed to delete expense'));
        }
    };

    return (
        <div className="space-y-6">
            <PageHeader title="Expenses" subtitle="Day-to-day shop spending">
                {canManage && (
                    <button onClick={() => openForm(null)} className="btn btn-primary gap-2">
                        <Icon d={ICONS.plus} /> Add expense
                    </button>
                )}
            </PageHeader>

            <div className="card p-4 flex flex-wrap gap-3 items-end">
                <div>
                    <label htmlFor="exp-from" className="form-label">From</label>
                    <input id="exp-from" type="date" value={filters.startDate} onChange={(e) => setFilter('startDate', e.target.value)} className="form-input" />
                </div>
                <div>
                    <label htmlFor="exp-to" className="form-label">To</label>
                    <input id="exp-to" type="date" value={filters.endDate} onChange={(e) => setFilter('endDate', e.target.value)} className="form-input" />
                </div>
                <div>
                    <label htmlFor="exp-cat" className="form-label">Category</label>
                    <select id="exp-cat" value={filters.category_id} onChange={(e) => setFilter('category_id', e.target.value)} className="form-input min-w-[12rem]">
                        <option value="">All categories</option>
                        {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                </div>
            </div>

            <div className="grid grid-cols-2 gap-4 max-w-xl">
                <StatCard label="Total for this period" value={formatPrice(totalAmount)} tone={totalAmount > 0 ? 'negative' : 'default'} />
                <StatCard label="Entries" value={totalCount} />
            </div>

            {isLoading ? (
                <Spinner />
            ) : expenses.length === 0 ? (
                <EmptyState title="No expenses in this period" hint="Change the dates or add an expense." />
            ) : (
                <div className="card overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="table">
                            <thead>
                                <tr>
                                    <th>Date</th><th>Category</th><th>Description</th><th>Paid by</th>
                                    <th>Reference</th><th>Entered by</th><th className="text-right">Amount</th>
                                    {canManage && <th />}
                                </tr>
                            </thead>
                            <tbody>
                                {expenses.map((x) => (
                                    <tr key={x.id}>
                                        <td className="whitespace-nowrap">{formatDate(x.expense_date)}</td>
                                        <td>{x.category_name || <span className="text-gray-400">Uncategorised</span>}</td>
                                        <td>{x.description || '—'}</td>
                                        <td>{PAYMENT_METHOD_LABELS[x.payment_method] || x.payment_method}</td>
                                        <td>{x.reference || '—'}</td>
                                        <td>{x.entered_by || '—'}</td>
                                        <td className="text-right tabular-nums font-semibold">{formatPrice(x.amount)}</td>
                                        {canManage && (
                                            <td>
                                                <div className="flex justify-end gap-1">
                                                    <IconButton icon={ICONS.edit} label="Edit expense" onClick={() => openForm(x)} />
                                                    <IconButton icon={ICONS.trash} label="Delete expense" tone="danger" onClick={() => handleDelete(x)} />
                                                </div>
                                            </td>
                                        )}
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

            <Modal isOpen={!!editing} onClose={() => setEditing(null)} title={editing === 'new' ? 'Add expense' : 'Edit expense'} size="lg">
                <form onSubmit={handleSave} className="p-5 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label htmlFor="x-amount" className="form-label">Amount *</label>
                            <input
                                id="x-amount"
                                type="number"
                                inputMode="decimal"
                                min="0.01"
                                step="0.01"
                                required
                                value={form.amount ?? ''}
                                onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
                                className="form-input text-lg tabular-nums"
                                autoFocus
                            />
                        </div>
                        <div>
                            <label htmlFor="x-date" className="form-label">Date *</label>
                            <input id="x-date" type="date" required value={form.expense_date || ''} onChange={(e) => setForm((f) => ({ ...f, expense_date: e.target.value }))} className="form-input" />
                        </div>
                        <div className="sm:col-span-2">
                            <label htmlFor="x-cat" className="form-label">Category</label>
                            <div className="flex gap-2">
                                <select id="x-cat" value={form.category_id ?? ''} onChange={(e) => setForm((f) => ({ ...f, category_id: e.target.value }))} className="form-input flex-1">
                                    <option value="">Uncategorised</option>
                                    {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                                </select>
                                <input
                                    aria-label="New category name"
                                    placeholder="New category"
                                    value={newCategory}
                                    onChange={(e) => setNewCategory(e.target.value)}
                                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleAddCategory(); } }}
                                    className="form-input w-40"
                                />
                                <button type="button" onClick={handleAddCategory} disabled={!newCategory.trim()} className="btn btn-secondary">Add</button>
                            </div>
                        </div>
                        <div className="sm:col-span-2">
                            <p className="form-label">Paid by</p>
                            <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Paid by">
                                {METHODS.map((m) => (
                                    <button
                                        type="button"
                                        key={m}
                                        role="radio"
                                        aria-checked={form.payment_method === m}
                                        onClick={() => setForm((f) => ({ ...f, payment_method: m }))}
                                        className={`min-h-[44px] rounded-lg border-2 text-sm font-medium ${form.payment_method === m
                                            ? 'border-primary-600 bg-primary-50 text-primary-700 dark:bg-primary-900/30 dark:text-primary-300'
                                            : 'border-gray-200 dark:border-gray-700'}`}
                                    >
                                        {PAYMENT_METHOD_LABELS[m]}
                                    </button>
                                ))}
                            </div>
                            {editing === 'new' && form.payment_method === 'cash' && (
                                <p className="text-xs text-gray-500 mt-1">Cash expenses are taken out of your open cash register shift.</p>
                            )}
                        </div>
                        <div className="sm:col-span-2">
                            <label htmlFor="x-desc" className="form-label">Description</label>
                            <input id="x-desc" value={form.description || ''} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} className="form-input" placeholder="e.g. Electricity bill – November" />
                        </div>
                        <div className="sm:col-span-2">
                            <label htmlFor="x-ref" className="form-label">Reference</label>
                            <input id="x-ref" value={form.reference || ''} onChange={(e) => setForm((f) => ({ ...f, reference: e.target.value }))} className="form-input" placeholder="Bill / receipt number" />
                        </div>
                    </div>
                    <div className="flex gap-3">
                        <button type="button" onClick={() => setEditing(null)} className="flex-1 btn btn-secondary">Cancel</button>
                        <button type="submit" disabled={isSubmitting} className="flex-1 btn btn-primary">{isSubmitting ? 'Saving…' : 'Save'}</button>
                    </div>
                </form>
            </Modal>
        </div>
    );
};

export default ExpensesPage;
