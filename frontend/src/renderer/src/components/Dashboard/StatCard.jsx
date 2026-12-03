/**
 * Stat Card Component
 * 
 * Displays a single statistic with icon and optional alert styling
 */

import React from 'react';
import { TriangleAlert } from 'lucide-react';

const StatCard = ({ title, value, subtitle, icon, color, alert }) => {
    // Brand roles; red is reserved for status (always paired with icon + text).
    const colorClasses = {
        primary: 'bg-primary-100 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300',
        accent: 'bg-accent-100 dark:bg-accent-900/30 text-accent-700 dark:text-accent-300',
        neutral: 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300',
        critical: 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300'
    };

    return (
        <div className={`card p-6 ${alert ? 'ring-2 ring-red-500' : ''}`}>
            <div className="flex items-center justify-between">
                <div className="flex-1">
                    <p className="text-sm font-medium text-gray-500 dark:text-gray-400">
                        {title}
                    </p>
                    <p className="text-2xl font-bold text-gray-900 dark:text-white mt-1">
                        {value}
                    </p>
                    {subtitle && (
                        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                            {subtitle}
                        </p>
                    )}
                </div>
                <div aria-hidden="true" className={`w-12 h-12 rounded-lg flex items-center justify-center ${colorClasses[color] || colorClasses.neutral}`}>
                    {icon}
                </div>
            </div>
            {alert && (
                <div className="mt-3 flex items-center text-sm text-red-600 dark:text-red-400">
                    <TriangleAlert className="w-4 h-4 mr-1" aria-hidden="true" />
                    Attention needed
                </div>
            )}
        </div>
    );
};

export default StatCard;
