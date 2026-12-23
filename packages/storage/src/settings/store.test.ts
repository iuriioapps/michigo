import { describe, expect, it as base, onTestFinished } from 'vitest';

import { openDatabase } from '../open';
import { dataDir as dataDirFixture } from '../test/fixtures';
import { createSettingsStore } from './store';

const it = base.extend('dataDir', dataDirFixture);

describe('createSettingsStore', () => {
    it('starts from the defaults and keeps a change after the database opens again', async ({
        dataDir
    }) => {
        const first = await openDatabase({ dataDir, now: () => 0 });
        const store = createSettingsStore(first);
        expect(await store.get()).toEqual({ theme: 'system' });

        await store.set({ theme: 'dark' });
        await store.set({});
        first.close();

        const second = await openDatabase({ dataDir, now: () => 0 });
        onTestFinished(() => {
            second.close();
        });
        expect(await createSettingsStore(second).get()).toEqual({ theme: 'dark' });

        // A value that this version does not know.
        second.exec(`UPDATE settings SET value = '{"theme":"sepia"}'`);
        expect(await createSettingsStore(second).get()).toEqual({ theme: 'system' });
    });
});
