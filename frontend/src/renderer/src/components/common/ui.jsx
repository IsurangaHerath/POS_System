/**
 * Small shared UI building blocks used by the back-office pages.
 * Built on the existing Tailwind component classes in index.css.
 */

import React from 'react';

export const ICONS = {
    plus: 'M12 4v16m8-8H4',
    search: 'M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z',
    edit: 'M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z',
    trash: 'M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16',
    cash: 'M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z',
    document: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
    print: 'M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z',
    inbox: 'M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4'
};

export const Icon = ({ d, className = 'w-5 h-5' }) => (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={d} />
    </svg>
);

export const PageHeader = ({ title, subtitle, children }) => (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white">{title}</h1>
            {subtitle && <p className="text-gray-500 dark:text-gray-400 mt-1">{subtitle}</p>}
        </div>
        {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
);

export const Spinner = ({ className = 'h-64' }) => (
    <div className={`flex items-center justify-center ${className}`}>
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600" role="status" aria-label="Loading" />
    </div>
);

export const EmptyState = ({ title, hint, action }) => (
    <div className="card p-12 text-center">
        <Icon d={ICONS.inbox} className="w-12 h-12 mx-auto mb-3 text-gray-300 dark:text-gray-600" />
        <p className="font-medium text-gray-700 dark:text-gray-300">{title}</p>
        {hint && <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">{hint}</p>}
        {action && <div className="mt-4">{action}</div>}
    </div>
);

const TONES = {
    default: 'text-gray-900 dark:text-white',
    positive: 'text-green-600 dark:text-green-400',
    negative: 'text-red-600 dark:text-red-400',
    warning: 'text-amber-600 dark:text-amber-400'
};

export const StatCard = ({ label, value, tone = 'default', hint }) => (
    <div className="card p-4">
        <p className="text-sm text-gray-500 dark:text-gray-400">{label}</p>
        <p className={`text-2xl font-bold tabular-nums mt-1 ${TONES[tone]}`}>{value}</p>
        {hint && <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{hint}</p>}
    </div>
);

/** Icon-only button with an accessible label. */
export const IconButton = ({ icon, label, onClick, tone = 'default', disabled }) => {
    const toneClass = tone === 'danger'
        ? 'hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20'
        : 'hover:text-primary-600 hover:bg-primary-50 dark:hover:bg-primary-900/20';
    return (
        <button
            type="button"
            onClick={onClick}
            disabled={disabled}
            aria-label={label}
            title={label}
            className={`p-2 rounded-lg text-gray-400 disabled:opacity-40 ${toneClass}`}
        >
            <Icon d={icon} className="w-4 h-4" />
        </button>
    );
};

/** Extracts a user-facing message from an axios error (backend: { error: { message } }). */
export const apiErrorMessage = (err, fallback = 'Something went wrong') =>
    err?.response?.data?.error?.message || err?.response?.data?.message || fallback;

export const formatDateTime = (value) =>
    value ? new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '—';

export const formatDate = (value) =>
    value ? new Date(value).toLocaleDateString('en-GB', { dateStyle: 'medium' }) : '—';

export const todayISO = () => {
    const d = new Date();
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

export const PAYMENT_METHOD_LABELS = {
    cash: 'Cash',
    card: 'Card',
    qr: 'LankaQR',
    bank_transfer: 'Bank transfer',
    credit: 'Credit',
    mixed: 'Split',
    store_credit: 'Store credit'
};
