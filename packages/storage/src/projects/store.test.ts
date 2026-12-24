import type { DatabaseSync } from 'node:sqlite';

import { describe, expect, it as base } from 'vitest';

import { openDatabase } from '../open';
import { dataDir as dataDirFixture, market } from '../test/fixtures';
import { createStores } from '../stores';
import { createProjectStore } from './store';

const it = base.extend('dataDir', dataDirFixture);

/** How many Sources and Projects the database still holds, hidden ones too. */
const left = (db: DatabaseSync) =>
    db.prepare('SELECT (SELECT count(*) FROM sources) + count(*) AS n FROM projects').get()?.['n'];

describe('createProjectStore', () => {
    it('lists Projects oldest first, and those of one moment in the order they were made', async ({
        dataDir
    }) => {
        const times = [200, 100, 200];
        const now = () => times.shift() ?? 0;
        using db = await openDatabase({ dataDir, now });
        const store = createProjectStore(db, now);

        const second = await store.create({ name: '風の図書館' });
        const first = await store.create({ name: 'Starfall' });
        const third = await store.create({ name: 'Lyrics' });

        expect(await store.list()).toEqual([first, second, third]);
        expect(first).toEqual({ id: first.id, name: 'Starfall', createdAt: 100 });
    });

    it('renames one Project and keeps its place in the list', async ({ dataDir }) => {
        using db = await openDatabase({ dataDir, now: () => 100 });
        const store = createProjectStore(db, () => 100);
        const renamed = await store.create({ name: 'Starfall' });
        const other = await store.create({ name: '風の図書館' });

        await store.rename({ id: renamed.id, name: '星降る森' });

        expect(await store.list()).toEqual([{ ...renamed, name: '星降る森' }, other]);
    });

    it('deletes one Project and leaves the others, and accepts one that is gone', async ({
        dataDir
    }) => {
        using db = await openDatabase({ dataDir, now: () => 100 });
        const store = createProjectStore(db, () => 100);
        const kept = await store.create({ name: 'Starfall' });
        const gone = await store.create({ name: '風の図書館' });

        await store.delete(gone.id);
        await store.delete(gone.id);

        expect(await store.list()).toEqual([kept]);
    });

    it('hides a deleted Project at once and removes its Sources one by one, also after a restart', async ({
        dataDir
    }) => {
        {
            using db = await openDatabase({ dataDir, now: () => 100 });
            const { projects, sources } = createStores(db, () => 100);
            const { id } = await projects.create({ name: 'Starfall' });
            await sources.create(market(id));
            await sources.create(market(id));

            await projects.delete(id);

            await expect(projects.list()).resolves.toEqual([]);
            await expect(sources.create(market(id))).rejects.toThrow('source.projectGone');
            expect(left(db)).toBe(2);
        }
        using db = await openDatabase({ dataDir, now: () => 100 });
        createStores(db, () => 100);

        await expect.poll(() => left(db)).toBe(0);
    });
});
