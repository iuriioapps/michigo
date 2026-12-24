import { describe, expect, it as base } from 'vitest';

import { DEFAULT_SETTINGS } from '@michigo/core/schemas';

import { openDatabase } from '../open';
import { dataDir as dataDirFixture } from '../test/fixtures';
import { createSettingsStore } from './store';

const it = base.extend('dataDir', dataDirFixture);

describe('createSettingsStore', () => {
    it('starts from the defaults and keeps a change after the database opens again', async ({
        dataDir
    }) => {
        using first = await openDatabase({ dataDir, now: () => 0 });
        const store = createSettingsStore(first);
        expect(await store.get()).toEqual(DEFAULT_SETTINGS);

        const chosen = {
            theme: 'dark',
            manifestUrl: 'https://example.org/m.json',
            skippedReferenceData: ['jiten'],
            coverageTarget: 80,
            showGetStarted: false
        } as const;
        await store.set({ ...chosen, skippedReferenceData: ['jiten'] });
        await store.set({});
        first.close();

        using second = await openDatabase({ dataDir, now: () => 0 });
        expect(await createSettingsStore(second).get()).toEqual(chosen);

        await createSettingsStore(second).set({
            manifestUrl: null,
            skippedReferenceData: [],
            coverageTarget: 95,
            showGetStarted: true
        });
        expect(await createSettingsStore(second).get()).toEqual({
            ...DEFAULT_SETTINGS,
            theme: 'dark'
        });

        // A value that this version does not know.
        second.exec(
            `UPDATE settings SET value = '{"theme":"sepia","manifestUrl":"file:///x","skippedReferenceData":["jiten"],"coverageTarget":0,"showGetStarted":1}'`
        );
        expect(await createSettingsStore(second).get()).toEqual({
            ...DEFAULT_SETTINGS,
            skippedReferenceData: ['jiten']
        });
    });
});
