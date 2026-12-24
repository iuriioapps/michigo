import { describe, expect, it as base, onTestFinished } from 'vitest';

import { openDatabase } from '../open';
import { dataDir as dataDirFixture } from '../test/fixtures';
import { createProjectStore } from './store';

const it = base.extend('dataDir', dataDirFixture);

describe('createProjectStore', () => {
    it('lists Projects oldest first, and those of one moment in the order they were made', async ({
        dataDir
    }) => {
        const times = [200, 100, 200];
        const now = () => times.shift() ?? 0;
        const db = await openDatabase({ dataDir, now });
        onTestFinished(() => {
            db.close();
        });
        const store = createProjectStore(db, now);

        const second = await store.create({ name: '風の図書館' });
        const first = await store.create({ name: 'Starfall' });
        const third = await store.create({ name: 'Lyrics' });

        expect(await store.list()).toEqual([first, second, third]);
        expect(first).toEqual({ id: first.id, name: 'Starfall', createdAt: 100 });
    });

    it('renames one Project and keeps its place in the list', async ({ dataDir }) => {
        const db = await openDatabase({ dataDir, now: () => 100 });
        onTestFinished(() => {
            db.close();
        });
        const store = createProjectStore(db, () => 100);
        const renamed = await store.create({ name: 'Starfall' });
        const other = await store.create({ name: '風の図書館' });

        await store.rename({ id: renamed.id, name: '星降る森' });

        expect(await store.list()).toEqual([{ ...renamed, name: '星降る森' }, other]);
    });

    it('deletes one Project and leaves the others, and accepts one that is gone', async ({
        dataDir
    }) => {
        const db = await openDatabase({ dataDir, now: () => 100 });
        onTestFinished(() => {
            db.close();
        });
        const store = createProjectStore(db, () => 100);
        const kept = await store.create({ name: 'Starfall' });
        const gone = await store.create({ name: '風の図書館' });

        await store.delete(gone.id);
        await store.delete(gone.id);

        expect(await store.list()).toEqual([kept]);
    });
});
