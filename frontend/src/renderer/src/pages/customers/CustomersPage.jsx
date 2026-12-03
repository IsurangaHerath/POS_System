/**
 * Customers Page
 *
 * Customer accounts with credit (udharata): list and search, add/edit,
 * view a statement, and record payments against the outstanding balance.
 */

import React, { useCallback, useEffect, useState } from 'react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useCurrency } from '../../context/CurrencyContext';
import Modal from '../../components/common/Modal';
import Pagination from '../../components/common/Pagination';
import {
    PageHeader, Spinner, EmptyState, Icon, ICONS, IconButton,
    apiErrorMessage, formatDateTime, PAYMENT_METHOD_LABELS
} from '../../components/common/ui';

const EMPTY_FORM = {
    name: '', phone: '', email: '', nic: '', address: '', city: '', credit_limit: '', notes: ''
};
const PAYMENT_METHODS = ['cash', 'card', 'bank_transfer', 'qr'];

const CustomersPage = () => {
    const { hasPermission, isAdmin } = useAuth();
    const { success, error } = useToast();
    const { formatPrice } = useCurrency();

    const canManage = hasPermission('manage_customers');
    const canTakePayment = hasPermission('manage_customer_credit');

    const [customers, setCustomers] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');
    const [onlyWithBalance, setOnlyWithBalance] = useState(false);
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);

    const [editing, setEditing] = useState(null); // null | 'new' | customer
    const [form, setForm] = useState(EMPTY_FORM);
    const [paying, setPaying] = useState(null);
    const [payment, setPayment] = useState({ amount: '', method: 'cash', reference: '', notes: '' });
    const [statement, setStatement] = useState(null);
    const [isSubmitting, setIsSubmitting] = useState(false);

    useEffect(() => {
        const t = setTimeout(() => { setDebouncedSearch(search.trim()); setPage(1); }, 300);
        return () => clearTimeout(t);
    }, [search]);

    const load = useCallback(async () => {
        setIsLoading(true);
        try {
            const params = { page, limit: 20, is_active: true };
            if (debouncedSearch) params.search = debouncedSearch;
            if (onlyWithBalance) params.has_balance = true;
            const res = await api.get('/customers', { params });
            setCustomers(res.data.data || []);
            setTotalPages(res.data.pagination?.totalPages || 1);
        } catch (err) {
            error(apiErrorMessage(err, 'Failed to load customers'));
        } finally {
            setIsLoading(false);
        }
    }, [page, debouncedSearch, onlyWithBalance, error]);

    useEffect(() => { load(); }, [load]);

    const openForm = (customer) => {
        setEditing(customer || 'new');
        setForm(customer ? {
            name: customer.name || '',
            phone: customer.phone || '',
            email: customer.email || '',
            nic: customer.nic || '',
            address: customer.address || '',
            city: customer.city || '',
            credit_limit: customer.credit_limit ?? '',
            notes: customer.notes || ''
        } : EMPTY_FORM);
    };

    const handleSave = async (e) => {
        e.preventDefault();
        if (!form.name.trim()) { error('Name is required'); return; }
        setIsSubmitting(true);
        const body = {
            ...form,
            name: form.name.trim(),
            credit_limit: parseFloat(form.credit_limit) || 0
        };
        Object.keys(body).forEach((k) => { if (body[k] === '') body[k] = null; });
        try {
            if (editing === 'new') {
                await api.post('/customers', body);
                success('Customer added');
            } else {
                await api.put(`/customers/${editing.id}`, body);
                success('Customer updated');
            }
            setEditing(null);
            load();
        } catch (err) {
            error(apiErrorMessage(err, 'Failed to save customer'));
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleDeactivate = async (customer) => {
        if (!window.confirm(`Deactivate ${customer.name}? Their history is kept.`)) return;
        try {
            await api.delete(`/customers/${customer.id}`);
            success('Customer deactivated');
            load();
        } catch (err) {
            error(apiErrorMessage(err, 'Failed to deactivate customer'));
        }
    };

    const openPayment = (customer) => {
        setPaying(customer);
        setPayment({ amount: Number(customer.balance) > 0 ? String(Number(customer.balance)) : '', method: 'cash', reference: '', notes: '' });
    };

    const handlePayment = async (e) => {
        e.preventDefault();
        const amount = parseFloat(payment.amount);
        if (!amount || amount <= 0) { error('Enter a valid amount'); return; }
        setIsSubmitting(true);
        try {
            await api.post(`/customers/${paying.id}/payments`, {
                amount,
                method: payment.method,
                reference: payment.reference || null,
                notes: payment.notes || null
            });
            success(`Payment of ${formatPrice(amount)} recorded`);
            setPaying(null);
            load();
        } catch (err) {
            error(apiErrorMessage(err, 'Failed to record payment'));
        } finally {
            setIsSubmitting(false);
        }
    };

    const openStatement = async (customer) => {
        try {
            const res = await api.get(`/customers/${customer.id}/statement`);
            setStatement(res.data.data);
        } catch (err) {
            error(apiErrorMessage(err, 'Failed to load statement'));
        }
    };

    const field = (name, label, props = {}) => (
        <div className={props.wide ? 'sm:col-span-2' : ''}>
            <label htmlFor={`cust-${name}`} className="form-label">{label}</label>
            <input
                id={`cust-${name}`}
                value={form[name]}
                onChange={(e) => setForm((f) => ({ ...f, [name]: e.target.value }))}
                className="form-input"
                {...props.input}
            />
        </div>
    );

    return (
        <div className="space-y-6">
            <PageHeader title="Customers" subtitle="Customer accounts and credit">
                {canManage && (
                    <button onClick={() => openForm(null)} className="btn btn-primary gap-2">
                        <Icon d={ICONS.plus} /> Add customer
                    </button>
                )}
            </PageHeader>

            <div className="card p-4 flex flex-col sm:flex-row gap-3 sm:items-center">
                <div className="relative flex-1">
                    <Icon d={ICONS.search} className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                    <input
                        type="text"
                        aria-label="Search customers"
                        placeholder="Search by name, phone or code"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        className="form-input pl-10"
                    />
                </div>
                <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300 whitespace-nowrap">
                    <input
                        type="checkbox"
                        checked={onlyWithBalance}
                        onChange={(e) => { setOnlyWithBalance(e.target.checked); setPage(1); }}
                        className="w-4 h-4 rounded"
                    />
                    Only with balance due
                </label>
            </div>

            {isLoading ? (
                <Spinner />
            ) : customers.length === 0 ? (
                <EmptyState
                    title="No customers found"
                    hint={debouncedSearch || onlyWithBalance ? 'Try a different search or filter.' : 'Add your first customer to start selling on credit.'}
                />
            ) : (
                <div className="card overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="table">
                            <thead>
                                <tr>
                                    <th>Customer</th><th>Phone</th><th>City</th>
                                    <th className="text-right">Credit limit</th><th className="text-right">Balance due</th>
                                    <th className="text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {customers.map((c) => {
                                    const balance = Number(c.balance) || 0;
                                    const limit = Number(c.credit_limit) || 0;
                                    const overLimit = limit > 0 && balance > limit;
                                    return (
                                        <tr key={c.id}>
                                            <td>
                                                <p className="font-medium text-gray-900 dark:text-white">{c.name}</p>
                                                {c.code && <p className="text-xs text-gray-500">{c.code}</p>}
                                            </td>
                                            <td>{c.phone || '—'}</td>
                                            <td>{c.city || '—'}</td>
                                            <td className="text-right tabular-nums">{limit > 0 ? formatPrice(limit) : '—'}</td>
                                            <td className={`text-right tabular-nums font-semibold ${overLimit ? 'text-red-600' : balance > 0 ? 'text-amber-600' : 'text-gray-500'}`}>
                                                {formatPrice(balance)}
                                            </td>
                                            <td>
                                                <div className="flex justify-end items-center gap-1">
                                                    <button onClick={() => openStatement(c)} className="btn btn-secondary btn-sm">Statement</button>
                                                    {canTakePayment && balance > 0 && (
                                                        <button onClick={() => openPayment(c)} className="btn btn-success btn-sm">Receive</button>
                                                    )}
                                                    {canManage && <IconButton icon={ICONS.edit} label={`Edit ${c.name}`} onClick={() => openForm(c)} />}
                                                    {isAdmin && <IconButton icon={ICONS.trash} label={`Deactivate ${c.name}`} tone="danger" onClick={() => handleDeactivate(c)} />}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                    {totalPages > 1 && (
                        <div className="p-4"><Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} /></div>
                    )}
                </div>
            )}

            {/* Add / edit */}
            <Modal isOpen={!!editing} onClose={() => setEditing(null)} title={editing === 'new' ? 'Add customer' : 'Edit customer'} size="xl">
                <form onSubmit={handleSave} className="p-5 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {field('name', 'Name *', { wide: true, input: { required: true, autoFocus: true } })}
                        {field('phone', 'Phone', { input: { type: 'tel', placeholder: '07X XXX XXXX' } })}
                        {field('email', 'Email', { input: { type: 'email' } })}
                        {field('nic', 'NIC')}
                        {field('city', 'City')}
                        {field('address', 'Address', { wide: true })}
                        {field('credit_limit', 'Credit limit', { input: { type: 'number', min: 0, step: '0.01', placeholder: '0 = no credit' } })}
                    </div>
                    <div>
                        <label htmlFor="cust-notes" className="form-label">Notes</label>
                        <textarea id="cust-notes" rows={2} value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} className="form-input" />
                    </div>
                    <div className="flex gap-3">
                        <button type="button" onClick={() => setEditing(null)} className="flex-1 btn btn-secondary">Cancel</button>
                        <button type="submit" disabled={isSubmitting} className="flex-1 btn btn-primary">{isSubmitting ? 'Saving…' : 'Save'}</button>
                    </div>
                </form>
            </Modal>

            {/* Receive payment */}
            <Modal isOpen={!!paying} onClose={() => setPaying(null)} title="Receive payment" size="md">
                {paying && (
                    <form onSubmit={handlePayment} className="p-5 space-y-4">
                        <div className="text-center py-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg">
                            <p className="text-sm text-gray-500">{paying.name} owes</p>
                            <p className="text-3xl font-bold text-amber-600 tabular-nums">{formatPrice(paying.balance)}</p>
                        </div>
                        <div>
                            <label htmlFor="pay-amount" className="form-label">Amount received</label>
                            <input
                                id="pay-amount"
                                type="number"
                                inputMode="decimal"
                                min="0.01"
                                step="0.01"
                                value={payment.amount}
                                onChange={(e) => setPayment((p) => ({ ...p, amount: e.target.value }))}
                                className="form-input text-xl tabular-nums"
                                autoFocus
                            />
                        </div>
                        <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Payment method">
                            {PAYMENT_METHODS.map((m) => (
                                <button
                                    type="button"
                                    key={m}
                                    role="radio"
                                    aria-checked={payment.method === m}
                                    onClick={() => setPayment((p) => ({ ...p, method: m }))}
                                    className={`min-h-[44px] rounded-lg border-2 text-sm font-medium ${payment.method === m
                                        ? 'border-primary-600 bg-primary-50 text-primary-700 dark:bg-primary-900/30 dark:text-primary-300'
                                        : 'border-gray-200 dark:border-gray-700'}`}
                                >
                                    {PAYMENT_METHOD_LABELS[m]}
                                </button>
                            ))}
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label htmlFor="pay-ref" className="form-label">Reference</label>
                                <input id="pay-ref" value={payment.reference} onChange={(e) => setPayment((p) => ({ ...p, reference: e.target.value }))} className="form-input" placeholder="Receipt / slip no." />
                            </div>
                            <div>
                                <label htmlFor="pay-notes" className="form-label">Notes</label>
                                <input id="pay-notes" value={payment.notes} onChange={(e) => setPayment((p) => ({ ...p, notes: e.target.value }))} className="form-input" />
                            </div>
                        </div>
                        <div className="flex gap-3">
                            <button type="button" onClick={() => setPaying(null)} className="flex-1 btn btn-secondary">Cancel</button>
                            <button type="submit" disabled={isSubmitting} className="flex-1 btn btn-success">{isSubmitting ? 'Saving…' : 'Record payment'}</button>
                        </div>
                    </form>
                )}
            </Modal>

            {/* Statement */}
            <Modal isOpen={!!statement} onClose={() => setStatement(null)} title={statement ? `Statement — ${statement.customer.name}` : ''} size="full">
                {statement && (
                    <div className="p-5 space-y-4">
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm">
                            <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-700/50">
                                <p className="text-gray-500">Balance due</p>
                                <p className="text-xl font-bold text-amber-600 tabular-nums">{formatPrice(statement.current_balance)}</p>
                            </div>
                            <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-700/50">
                                <p className="text-gray-500">Credit limit</p>
                                <p className="text-xl font-bold tabular-nums">{Number(statement.credit_limit) > 0 ? formatPrice(statement.credit_limit) : '—'}</p>
                            </div>
                            <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-700/50">
                                <p className="text-gray-500">Phone</p>
                                <p className="text-xl font-bold">{statement.customer.phone || '—'}</p>
                            </div>
                        </div>
                        {statement.entries.length === 0 ? (
                            <p className="text-center text-gray-500 py-6">No activity yet</p>
                        ) : (
                            <div className="overflow-x-auto max-h-[55vh]">
                                <table className="table">
                                    <thead>
                                        <tr>
                                            <th>Date</th><th>Type</th><th>Reference</th><th>Method</th>
                                            <th className="text-right">Charged</th><th className="text-right">Paid / returned</th>
                                            <th className="text-right">Running balance</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {statement.entries.map((e) => {
                                            const isCharge = e.type === 'sale';
                                            const cancelled = e.status && e.status !== 'completed';
                                            return (
                                                <tr key={`${e.type}-${e.id}`} className={cancelled ? 'opacity-50' : ''}>
                                                    <td className="whitespace-nowrap">{formatDateTime(e.date)}</td>
                                                    <td className="capitalize">{e.type}{cancelled ? ` (${e.status})` : ''}</td>
                                                    <td>{e.reference_no || '—'}</td>
                                                    <td>{PAYMENT_METHOD_LABELS[e.payment_method] || e.payment_method || '—'}</td>
                                                    <td className="text-right tabular-nums">{isCharge ? formatPrice(e.amount) : ''}</td>
                                                    <td className="text-right tabular-nums text-green-600">{!isCharge ? formatPrice(e.amount) : ''}</td>
                                                    <td className="text-right tabular-nums font-medium">{formatPrice(e.running_balance)}</td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                        <p className="text-xs text-gray-500">
                            "Charged" is the part of each sale put on credit. The running balance covers the last 50 events of each kind.
                        </p>
                    </div>
                )}
            </Modal>
        </div>
    );
};

export default CustomersPage;
