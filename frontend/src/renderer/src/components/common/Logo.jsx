/**
 * Brand logo: receipt mark on a teal tile + "POS Lanka" wordmark.
 * The same mark is served as /logo.svg and /favicon.svg (frontend/public).
 */
import React from 'react';

export const LogoMark = ({ size = 32, className = '' }) => (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden="true">
        <rect width="64" height="64" rx="14" className="fill-primary-600" />
        <path d="M20 13h24a2 2 0 0 1 2 2v36l-4.67-3-4.66 3-4.67-3-4.67 3-4.66-3L18 51V15a2 2 0 0 1 2-2z" fill="#fff" />
        <rect x="23" y="21" width="18" height="3.5" rx="1.75" className="fill-primary-700" />
        <rect x="23" y="28.5" width="11" height="3.5" rx="1.75" className="fill-primary-200" />
        <circle cx="36.5" cy="39.5" r="4.5" className="fill-accent-400" />
    </svg>
);

const Logo = ({ size = 32, showName = true, className = '', nameClassName = 'text-xl' }) => (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
        <LogoMark size={size} />
        {showName && (
            <span className={`font-bold tracking-tight text-gray-900 dark:text-white ${nameClassName}`}>
                POS <span className="text-primary-600 dark:text-primary-400">Lanka</span>
            </span>
        )}
        <span className="sr-only">POS Lanka</span>
    </span>
);

export default Logo;
