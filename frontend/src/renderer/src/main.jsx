/**
 * React Application Entry Point
 */

import React from 'react';
import ReactDOM from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import App from './App';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { CartProvider } from './context/CartContext';
import { I18nProvider } from './context/I18nContext';

// Self-hosted fonts (no third-party requests): Inter for Latin, Noto for Sinhala/Tamil.
import '@fontsource-variable/inter';
import '@fontsource/noto-sans-sinhala/400.css';
import '@fontsource/noto-sans-sinhala/600.css';
import '@fontsource/noto-sans-tamil/400.css';
import '@fontsource/noto-sans-tamil/600.css';
import './index.css';

// Get root element
const root = ReactDOM.createRoot(document.getElementById('root'));

// Render application
root.render(
    <React.StrictMode>
        <HashRouter>
            <ThemeProvider>
                <I18nProvider>
                <ToastProvider>
                    <CartProvider>
                        <AuthProvider>
                            <App />
                        </AuthProvider>
                    </CartProvider>
                </ToastProvider>
                </I18nProvider>
            </ThemeProvider>
        </HashRouter>
    </React.StrictMode>
);
