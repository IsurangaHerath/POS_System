/**
 * Tailwind CSS Configuration
 */

/** @type {import('tailwindcss').Config} */
export default {
    content: [
        './src/renderer/index.html',
        './src/renderer/src/**/*.{js,ts,jsx,tsx}'
    ],
    darkMode: 'class',
    theme: {
        extend: {
            colors: {
                // Brand: deep teal (primary) + saffron (accent). One place to rebrand.
                // primary-600 on white and white on primary-600 both meet WCAG AA.
                primary: {
                    50: '#effcf9',
                    100: '#c8f5ec',
                    200: '#92ebda',
                    300: '#55d9c3',
                    400: '#26bfaa',
                    500: '#0ea392',
                    600: '#08806f',
                    700: '#0a675b',
                    800: '#0c524a',
                    900: '#0f443e',
                    950: '#032826'
                },
                accent: {
                    50: '#fff8eb',
                    100: '#feeac6',
                    200: '#fdd389',
                    300: '#fcb64b',
                    400: '#fb9b22',
                    500: '#f57a0b',
                    600: '#d95806',
                    700: '#b43b09',
                    800: '#922e0e',
                    900: '#78270f',
                    950: '#451103'
                }
            },
            fontFamily: {
                // Inter for Latin, Noto for Sinhala and Tamil (all self-hosted via @fontsource).
                sans: ['"Inter Variable"', 'Inter', '"Noto Sans Sinhala"', '"Noto Sans Tamil"', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif']
            },
            animation: {
                'fade-in': 'fadeIn 0.3s ease-in-out',
                'slide-up': 'slideUp 0.3s ease-out',
                'slide-down': 'slideDown 0.3s ease-out'
            }
        }
    },
    plugins: []
};
