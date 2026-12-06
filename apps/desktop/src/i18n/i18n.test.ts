import { describe, expect, it } from 'vitest';

import { i18n } from './index';

describe('the English catalog', () => {
    it('picks the plural form from the count', () => {
        expect(i18n.t('patterns.appSidebar.referenceData.updateAvailable', { count: 1 })).toBe(
            'Reference data: 1 update available'
        );
        expect(i18n.t('patterns.appSidebar.referenceData.updateAvailable', { count: 0 })).toBe(
            'Reference data: 0 updates available'
        );
    });

    it('formats numbers with Intl in the active language', () => {
        expect(i18n.t('patterns.appSidebar.referenceData.updateAvailable', { count: 1234 })).toBe(
            'Reference data: 1,234 updates available'
        );
        expect(i18n.t('patterns.appSidebar.count', { count: 1_000_000 })).toBe('1,000,000');
    });

    it('fills in variables', () => {
        expect(i18n.t('settings.appVersion', { app: 'Michigo', version: '1.0.0' })).toBe(
            'Michigo 1.0.0'
        );
    });

    it('rejects a misspelled key and a missing variable at compile time', () => {
        // @ts-expect-error -- a key that is not in the catalog
        expect(i18n.t('patterns.appSidebar.referenceData.updateAvailabl', { count: 1 })).toBe(
            'patterns.appSidebar.referenceData.updateAvailabl'
        );
        // @ts-expect-error -- the plural forms take `count`
        expect(i18n.t('patterns.appSidebar.referenceData.updateAvailable')).toBe(
            'patterns.appSidebar.referenceData.updateAvailable'
        );
    });

    it('formats a Temporal instant with Intl in the active language', () => {
        const date = Temporal.Instant.fromEpochMilliseconds(1_790_294_400_000);

        expect(i18n.t('format.date', { date })).toBe('Sep 25, 2026');
        expect(i18n.t('format.dateTime', { date })).toBe('Sep 25, 2026, 12:00 AM');
        // @ts-expect-error -- dates are Temporal values, never a `Date`
        i18n.t('format.date', { date: new Date() });
    });

    it('sets the document language', () => {
        expect(document.documentElement.lang).toBe('en');
    });
});
