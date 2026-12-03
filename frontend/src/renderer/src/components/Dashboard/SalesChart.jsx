/**
 * Sales Chart
 *
 * Single-series bar chart of completed-sale revenue for the selected period,
 * loaded from GET /dashboard/sales-chart (every bucket returned, zeros included).
 * Design: one brand hue (primary-500, validated for light and dark surfaces),
 * thin bars with 4px rounded tops, recessive grid, hover tooltip, period total as
 * the headline, and a table view for screen readers / exact values.
 */
import React, { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { BarChart3, Table2 } from 'lucide-react';
import api from '../../services/api';
import { useCurrency } from '../../context/CurrencyContext';
import { useTheme } from '../../context/ThemeContext';

const PERIODS = [
    { id: 'day', label: 'Today', caption: 'by hour' },
    { id: 'week', label: '7 days', caption: 'by day' },
    { id: 'month', label: 'This month', caption: 'by day' },
    { id: 'year', label: 'This year', caption: 'by month' }
];

// Validated with the dataviz palette checks against white and gray-800 surfaces.
const BAR_COLOR = '#0ea392'; // primary-500

const compact = (value) => {
    const n = Number(value) || 0;
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1)}M`;
    if (n >= 1_000) return `${(n / 1_000).toFixed(n >= 10_000 ? 0 : 1)}k`;
    return String(Math.round(n));
};

const ChartTooltip = ({ active, payload, formatPrice }) => {
    if (!active || !payload?.length) return null;
    const point = payload[0].payload;
    return (
        <div className="rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 px-3 py-2 shadow-lg text-sm">
            <p className="text-gray-500 dark:text-gray-400">{point.label}</p>
            <p className="font-semibold text-gray-900 dark:text-white tabular-nums">{formatPrice(point.value)}</p>
        </div>
    );
};

const SalesChart = () => {
    const { formatPrice, currencySettings } = useCurrency();
    const { isDark } = useTheme();
    const [period, setPeriod] = useState('week');
    const [data, setData] = useState({ points: [], total: 0 });
    const [status, setStatus] = useState('loading'); // loading | ready | error
    const [showTable, setShowTable] = useState(false);
    const [reload, setReload] = useState(0);

    useEffect(() => {
        let cancelled = false;
        setStatus('loading');
        api.get('/dashboard/sales-chart', { params: { period } })
            .then((res) => {
                if (cancelled) return;
                const payload = res.data.data || {};
                setData({ points: payload.points || [], total: Number(payload.total) || 0 });
                setStatus('ready');
            })
            .catch(() => { if (!cancelled) setStatus('error'); });
        return () => { cancelled = true; };
    }, [period, reload]);

    const active = PERIODS.find((p) => p.id === period);
    const axisColor = isDark ? '#9ca3af' : '#6b7280'; // gray-400 / gray-500
    const gridColor = isDark ? '#374151' : '#e5e7eb'; // gray-700 / gray-200
    const isEmpty = status === 'ready' && data.total === 0;
    const many = data.points.length > 14;

    return (
        <section className="card" aria-labelledby="sales-chart-title">
            <div className="card-header flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div>
                    <h2 id="sales-chart-title" className="text-lg font-semibold text-gray-900 dark:text-white">
                        Sales
                    </h2>
                    <p className="text-2xl font-bold text-gray-900 dark:text-white tabular-nums mt-1">
                        {status === 'ready' ? formatPrice(data.total) : '—'}
                    </p>
                    <p className="text-sm text-gray-500 dark:text-gray-400">
                        Completed sales · {active.label.toLowerCase()}, {active.caption}
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <div className="inline-flex rounded-lg bg-gray-100 dark:bg-gray-700 p-1" role="group" aria-label="Period">
                        {PERIODS.map((p) => (
                            <button
                                key={p.id}
                                type="button"
                                onClick={() => setPeriod(p.id)}
                                aria-pressed={period === p.id}
                                className={`px-3 py-1.5 text-sm font-medium rounded-md transition-colors ${period === p.id
                                    ? 'bg-white dark:bg-gray-800 text-gray-900 dark:text-white shadow-sm'
                                    : 'text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white'}`}
                            >
                                {p.label}
                            </button>
                        ))}
                    </div>
                    <button
                        type="button"
                        onClick={() => setShowTable((v) => !v)}
                        aria-pressed={showTable}
                        aria-label={showTable ? 'Show chart' : 'Show as table'}
                        title={showTable ? 'Show chart' : 'Show as table'}
                        className="p-2 rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700"
                    >
                        {showTable ? <BarChart3 className="w-5 h-5" aria-hidden="true" /> : <Table2 className="w-5 h-5" aria-hidden="true" />}
                    </button>
                </div>
            </div>

            <div className="card-body">
                {status === 'loading' && (
                    <div className="h-64 flex items-center justify-center">
                        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600" role="status" aria-label="Loading chart" />
                    </div>
                )}
                {status === 'error' && (
                    <div className="h-64 flex flex-col items-center justify-center text-center">
                        <p className="text-gray-700 dark:text-gray-300 font-medium">Couldn't load sales</p>
                        <button type="button" onClick={() => setReload((n) => n + 1)} className="mt-2 text-sm text-primary-600 hover:underline">
                            Try again
                        </button>
                    </div>
                )}
                {status === 'ready' && showTable && (
                    <div className="max-h-64 overflow-y-auto">
                        <table className="table">
                            <caption className="sr-only">Sales {active.label.toLowerCase()}, {active.caption}</caption>
                            <thead><tr><th scope="col">{active.caption.replace('by ', '').replace(/^./, (c) => c.toUpperCase())}</th><th scope="col" className="text-right">Sales ({currencySettings.currency_symbol})</th></tr></thead>
                            <tbody>
                                {data.points.map((p) => (
                                    <tr key={p.key}><td>{p.label}</td><td className="text-right tabular-nums">{formatPrice(p.value)}</td></tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
                {status === 'ready' && !showTable && (
                    <div className="relative h-64" role="img" aria-label={`Bar chart of sales ${active.label.toLowerCase()}, total ${formatPrice(data.total)}. Use the table button for exact values.`}>
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={data.points} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} barCategoryGap={many ? '20%' : '30%'}>
                                <CartesianGrid vertical={false} stroke={gridColor} strokeDasharray="0" />
                                <XAxis
                                    dataKey="label"
                                    tick={{ fill: axisColor, fontSize: 12 }}
                                    tickLine={false}
                                    axisLine={{ stroke: gridColor }}
                                    interval={many ? 'preserveStartEnd' : 0}
                                    minTickGap={8}
                                />
                                <YAxis
                                    tickFormatter={compact}
                                    tick={{ fill: axisColor, fontSize: 12 }}
                                    tickLine={false}
                                    axisLine={false}
                                    width={44}
                                    allowDecimals={false}
                                />
                                <Tooltip
                                    cursor={{ fill: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(17,24,39,0.05)' }}
                                    content={<ChartTooltip formatPrice={formatPrice} />}
                                />
                                <Bar dataKey="value" fill={BAR_COLOR} radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false} />
                            </BarChart>
                        </ResponsiveContainer>
                        {isEmpty && (
                            <p className="absolute inset-0 flex items-center justify-center text-sm text-gray-500 dark:text-gray-400 pointer-events-none">
                                No sales {period === 'day' ? 'today' : `in ${active.label.toLowerCase()}`} yet
                            </p>
                        )}
                    </div>
                )}
            </div>
        </section>
    );
};

export default SalesChart;
