import { describe, expect, it as base } from 'vitest';

import { openDatabase } from '../open';
import { createStores } from '../stores';
import { dataDir as dataDirFixture, market } from '../test/fixtures';

const it = base.extend('dataDir', dataDirFixture);

describe('createWordStore', () => {
    it('gets a word with its Spellings, and names one that is gone', async ({ dataDir }) => {
        using db = await openDatabase({ dataDir, now: () => 100 });
        const { projects, sources, words } = createStores(db, () => 100);
        const project = await projects.create({ name: 'Starfall' });
        await sources.create(market(project.id));

        await expect(words.get(1)).resolves.toEqual({
            id: 1,
            known: false,
            spellings: [{ id: 1, text: '朝', reading: 'アサ' }]
        });
        await expect(words.get(99)).rejects.toThrow('word.notFound');
    });

    it('lists the Known words of one Source once', async ({ dataDir }) => {
        using db = await openDatabase({ dataDir, now: () => 100 });
        const { projects, sources, words } = createStores(db, () => 100);
        const project = await projects.create({ name: 'Starfall' });
        const all = await sources.create(market(project.id));
        const morning = await sources.create({
            ...market(project.id),
            occurrences: Int32Array.of(0, 0, 1, 0)
        });

        await words.setKnown({ ids: [1, 2], known: true });

        await expect(words.knownIn(all.id)).resolves.toEqual([1, 2]);
        await expect(words.knownIn(morning.id)).resolves.toEqual([1]);
    });
});
