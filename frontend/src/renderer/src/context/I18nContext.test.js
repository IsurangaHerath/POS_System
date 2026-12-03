import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dictionaries, LOCALES } from './I18nContext';

describe('i18n dictionaries', () => {
    const enKeys = Object.keys(dictionaries.en);

    test.each(LOCALES.filter((l) => l !== 'en'))('%s has every English key', (locale) => {
        const missing = enKeys.filter((k) => !(k in dictionaries[locale]));
        expect(missing).toEqual([]);
    });

    test('no empty translations', () => {
        for (const locale of LOCALES) {
            for (const [key, value] of Object.entries(dictionaries[locale])) {
                expect(value, `${locale}:${key}`).toBeTruthy();
            }
        }
    });

    test('every key used by the main layout exists in English', () => {
        const layout = readFileSync(fileURLToPath(new URL('../layouts/MainLayout.jsx', import.meta.url)), 'utf8');
        const used = [...layout.matchAll(/(?:tKey: |t\()'([a-zA-Z0-9.]+)'/g)].map((m) => m[1]);
        expect(used.length).toBeGreaterThan(10);
        expect(used.filter((k) => !(k in dictionaries.en))).toEqual([]);
    });
});
