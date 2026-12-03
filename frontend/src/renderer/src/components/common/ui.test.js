import { describe, expect, test } from 'vitest';
import { apiErrorMessage, todayISO } from './ui';

describe('apiErrorMessage', () => {
    test('reads the backend error envelope { error: { message } }', () => {
        const err = { response: { data: { error: { message: 'Insufficient stock' } } } };
        expect(apiErrorMessage(err, 'fallback')).toBe('Insufficient stock');
    });

    test('falls back to a top-level message, then the fallback', () => {
        expect(apiErrorMessage({ response: { data: { message: 'Old style' } } }, 'fb')).toBe('Old style');
        expect(apiErrorMessage(new Error('network'), 'fb')).toBe('fb');
        expect(apiErrorMessage(undefined)).toBe('Something went wrong');
    });
});

describe('todayISO', () => {
    test('returns a local YYYY-MM-DD date', () => {
        expect(todayISO()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });
});
