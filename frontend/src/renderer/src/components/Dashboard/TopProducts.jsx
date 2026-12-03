/**
 * Top Products Component
 * 
 * Displays list of top selling products
 */

import React from 'react';
import { Link } from 'react-router-dom';

const TopProducts = ({ products, formatCurrency }) => {
    // Real data only: never show invented rows on a live dashboard.
    const topProducts = products || [];

    // Calculate max quantity for progress bar
    const maxQuantity = Math.max(...topProducts.map(p => Number(p.quantity_sold) || 0), 1);

    return (
        <div className="card h-full">
            <div className="card-header flex items-center justify-between">
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                    Top Selling Products
                </h3>
                <Link
                    to="/reports"
                    className="text-sm text-primary-600 dark:text-primary-400 hover:underline"
                >
                    View All
                </Link>
            </div>
            <div className="card-body p-0">
                {topProducts.length === 0 && (
                    <p className="p-6 text-center text-gray-500 dark:text-gray-400">No sales yet: best sellers will appear here.</p>
                )}
                <div className="divide-y divide-gray-200 dark:divide-gray-700">
                    {topProducts.map((product, index) => (
                        <div key={product.id} className="px-6 py-4 hover:bg-gray-50 dark:hover:bg-gray-700/30">
                            <div className="flex items-center justify-between mb-2">
                                <div className="flex items-center gap-3">
                                    <span className="w-6 h-6 rounded-full bg-primary-100 dark:bg-primary-900/30 text-primary-600 dark:text-primary-400 flex items-center justify-center text-xs font-semibold">
                                        {index + 1}
                                    </span>
                                    <span className="font-medium text-gray-900 dark:text-white">
                                        {product.name}
                                    </span>
                                </div>
                                <span className="text-sm font-semibold text-gray-900 dark:text-white">
                                    {formatCurrency(product.revenue)}
                                </span>
                            </div>
                            <div className="flex items-center gap-3 ml-9">
                                <div className="flex-1 h-2 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                                    <div
                                        className="h-full bg-primary-500 rounded-full"
                                        style={{ width: `${(product.quantity_sold / maxQuantity) * 100}%` }}
                                    />
                                </div>
                                <span className="text-xs text-gray-500 dark:text-gray-400 w-16 text-right">
                                    {product.quantity_sold} sold
                                </span>
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
};

export default TopProducts;
