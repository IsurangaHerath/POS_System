/**
 * Vite Configuration
 * 
 * Configuration for React frontend development and build process.
 */

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
    plugins: [react()],

    // Root directory for the frontend
    root: 'src/renderer',

    // Public directory
    publicDir: '../../public',

    // Build configuration
    build: {
        outDir: '../../dist',
        emptyOutDir: true,
        // Never ship public sourcemaps. With Sentry configured, emit "hidden"
        // maps (no sourceMappingURL) so CI can upload them privately.
        sourcemap: process.env.VITE_SENTRY_DSN ? 'hidden' : false
    },

    // Unit tests (Vitest) live next to the code as *.test.js
    test: {
        root: '.',
        include: ['src/**/*.test.{js,jsx}'],
        environment: 'node'
    },

    // Resolve configuration
    resolve: {
        alias: {
            '@': path.resolve(__dirname, 'src/renderer/src')
        }
    },

    // Development server
    server: {
        port: 5173,
        strictPort: true,
        host: true,
        // Docker on Windows: bind-mounted files don't emit native change events
        watch: {
            usePolling: true,
            interval: 300
        },
        hmr: {
            clientPort: 5173
        }
    },

    // Environment variables prefix
    envPrefix: 'VITE_'
});
