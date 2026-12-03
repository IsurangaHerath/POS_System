/**
 * Modal dialog.
 *
 * Accessible by default: role="dialog" + aria-modal + labelled title, focus is
 * moved into the dialog and trapped there, and returned to the opener on close.
 * Stacked modals are supported: Escape and the scroll lock only affect the
 * top-most one.
 */
import React, { useEffect, useId, useRef } from 'react';

const FOCUSABLE = [
    'a[href]', 'button:not([disabled])', 'input:not([disabled]):not([type="hidden"])',
    'select:not([disabled])', 'textarea:not([disabled])', '[tabindex]:not([tabindex="-1"])'
].join(',');

// Open modals, bottom → top.
const stack = [];

const Modal = ({ isOpen, onClose, title, children, size = 'md' }) => {
    const titleId = useId();
    const dialogRef = useRef(null);
    const onCloseRef = useRef(onClose);
    onCloseRef.current = onClose;

    useEffect(() => {
        if (!isOpen) return undefined;

        const id = Symbol('modal');
        stack.push(id);
        const opener = document.activeElement;
        document.body.style.overflow = 'hidden';

        // Focus the first field unless something inside already took focus (autoFocus).
        const focusTimer = setTimeout(() => {
            const dialog = dialogRef.current;
            if (dialog && !dialog.contains(document.activeElement)) {
                const first = dialog.querySelector(FOCUSABLE);
                (first || dialog).focus();
            }
        }, 0);

        const handleKeyDown = (e) => {
            if (stack[stack.length - 1] !== id) return; // only the top-most modal reacts
            if (e.key === 'Escape') {
                e.stopPropagation();
                onCloseRef.current?.();
                return;
            }
            if (e.key === 'Tab' && dialogRef.current) {
                const items = [...dialogRef.current.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null);
                if (items.length === 0) { e.preventDefault(); return; }
                const first = items[0];
                const last = items[items.length - 1];
                if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
                else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
            }
        };
        document.addEventListener('keydown', handleKeyDown);

        return () => {
            clearTimeout(focusTimer);
            document.removeEventListener('keydown', handleKeyDown);
            stack.splice(stack.indexOf(id), 1);
            if (stack.length === 0) document.body.style.overflow = '';
            if (opener && typeof opener.focus === 'function' && document.contains(opener)) opener.focus();
        };
    }, [isOpen]);

    if (!isOpen) return null;

    const sizeClasses = {
        sm: 'max-w-sm',
        md: 'max-w-md',
        lg: 'max-w-lg',
        xl: 'max-w-xl',
        '2xl': 'max-w-2xl',
        full: 'max-w-4xl'
    };

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby={title ? titleId : undefined}
                tabIndex={-1}
                className={`modal ${sizeClasses[size]} animate-slide-up focus:outline-none`}
                onClick={(e) => e.stopPropagation()}
            >
                <div className="modal-header">
                    <h2 id={titleId} className="text-lg font-semibold text-gray-900 dark:text-white">
                        {title}
                    </h2>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close dialog"
                        className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700"
                    >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                    </button>
                </div>
                {children}
            </div>
        </div>
    );
};

export default Modal;
