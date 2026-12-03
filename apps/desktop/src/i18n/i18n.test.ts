import { describe, expect, it } from 'vitest';

import { i18n } from './index';

describe('the English catalog', () => {
    it('picks the plural form from the count', () => {
        expect(i18n.t('sidebar.dictionariesLoaded', { count: 1 })).toBe('1 dictionary loaded');
        expect(i18n.t('sidebar.dictionariesLoaded', { count: 0 })).toBe('0 dictionaries loaded');
    });

    it('formats numbers with Intl in the active language', () => {
        expect(i18n.t('sidebar.dictionariesLoaded', { count: 1234 })).toBe(
            '1,234 dictionaries loaded'
        );
        expect(i18n.t('nav.count', { count: 1_000_000 })).toBe('1,000,000');
    });

    it('fills in variables', () => {
        expect(i18n.t('settings.appVersion', { app: 'Michigo', version: '1.0.0' })).toBe(
            'Michigo 1.0.0'
        );
    });

    it('rejects a misspelled key and a missing variable at compile time', () => {
        // @ts-expect-error -- a key that is not in the catalog
        expect(i18n.t('sidebar.dictionariesLoade', { count: 1 })).toBe('sidebar.dictionariesLoade');
        // @ts-expect-error -- the plural forms take `count`
        expect(i18n.t('sidebar.dictionariesLoaded')).toBe('sidebar.dictionariesLoaded');
    });

    it('formats a Temporal instant with Intl in the active language', () => {
        const date = Temporal.Instant.fromEpochMilliseconds(1_790_294_400_000);

        expect(i18n.t('project.createdDate', { date })).toBe('Sep 25, 2026');
        expect(i18n.t('project.createdDateTime', { date })).toBe('Sep 25, 2026, 12:00 AM');
        // @ts-expect-error -- dates are Temporal values, never a `Date`
        i18n.t('project.createdDate', { date: new Date() });
    });

    it('sets the document language', () => {
        expect(document.documentElement.lang).toBe('en');
    });
});
