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
            spellings: [{ id: 1, text: '朝', reading: 'アサ' }],
            partsOfSpeech: ['noun'],
            partsOfSpeechChanged: false,
            translation: '',
            note: ''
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

    it('keeps what the learner writes about a word, also the part that did not change', async ({
        dataDir
    }) => {
        using db = await openDatabase({ dataDir, now: () => 100 });
        const { projects, sources, words } = createStores(db, () => 100);
        const { id } = await projects.create({ name: 'Starfall' });
        await sources.create(market(id));
        const found = async (search: string) => {
            const { rows } = await words.list({
                scope: { kind: 'project', id },
                known: 'all',
                search,
                sort: { by: 'word', desc: false },
                offset: 0,
                limit: 10
            });

            return rows.map(({ wordId }) => wordId);
        };

        await words.edit({ id: 1, translation: 'Morning' });
        await words.edit({ id: 1, note: 'a\nb' });
        await expect(words.get(1)).resolves.toMatchObject({ translation: 'Morning', note: 'a\nb' });
        // The note is not searched.
        await expect(found('morn')).resolves.toEqual([1]);
        await expect(found('a')).resolves.toEqual([]);
        const { csv } = await words.exportCsv({
            scope: { kind: 'project', id },
            known: 'all',
            search: 'MORN',
            sort: { by: 'word', desc: false }
        });
        expect(csv).toContain(',Morning,"a\nb",');

        await words.edit({ id: 1, translation: '' });
        await expect(found('morn')).resolves.toEqual([]);
        await words.edit({ id: 1, note: '' });
        expect(db.prepare('SELECT * FROM personal_dictionary').all()).toEqual([]);
        await expect(words.edit({ id: 99, note: 'a' })).rejects.toThrow('word.notFound');
    });

    it('goes by the Part of speech that the learner chose, until a reset', async ({ dataDir }) => {
        using db = await openDatabase({ dataDir, now: () => 100 });
        const { projects, sources, words } = createStores(db, () => 100);
        const { id } = await projects.create({ name: 'Starfall' });
        await sources.create(market(id));
        const scope = { kind: 'project', id } as const;
        const classes = async () => {
            const { partOfSpeech } = await words.filterValues({ scope, known: 'all' });

            return partOfSpeech.map(({ value, count }) => `${value} ${String(count)}`).join(', ');
        };
        const before = await classes();

        await words.edit({ id: 1, partsOfSpeech: ['verb', 'adverb'] });
        await expect(words.get(1)).resolves.toMatchObject({
            partsOfSpeech: ['verb', 'adverb'],
            partsOfSpeechChanged: true
        });
        await expect(classes()).resolves.toBe('verb 1, naAdjective 1, adverb 1, auxiliary 1');
        await expect(
            words.exportCsv({
                scope,
                known: 'all',
                partOfSpeech: ['verb'],
                sort: { by: 'word', desc: false }
            })
        ).resolves.toMatchObject({ count: 1 });

        // Another Source has the word, and the tokenizer says the same as before.
        await sources.create(market(id));
        await words.edit({ id: 1, partsOfSpeech: [] });
        await expect(words.get(1)).resolves.toMatchObject({
            partsOfSpeech: [],
            partsOfSpeechChanged: true
        });

        for (const reset of [null, ['noun' as const]]) {
            await words.edit({ id: 1, partsOfSpeech: ['verb'] });
            await words.edit({ id: 1, partsOfSpeech: reset });
            await expect(words.get(1)).resolves.toMatchObject({
                partsOfSpeech: ['noun'],
                partsOfSpeechChanged: false
            });
        }
        await expect(classes()).resolves.toBe(before);
    });
});
