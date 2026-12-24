import type { DatabaseSync } from 'node:sqlite';

import type { Logger } from '@michigo/core';
import { describe, expect, it as base, vi } from 'vitest';

import { openDatabase } from '../open';
import { dataDir as dataDirFixture, market } from '../test/fixtures';
import { type Stores, createStores } from '../stores';
import { createProjectStore } from './store';

const it = base.extend('dataDir', dataDirFixture);

/** How many Sources and Projects the database still holds, hidden ones too. */
const left = (db: DatabaseSync) =>
    db.prepare('SELECT (SELECT count(*) FROM sources) + count(*) AS n FROM projects').get()?.['n'];

const lexemes = (db: DatabaseSync) =>
    db
        .prepare('SELECT lexeme FROM words ORDER BY id')
        .all()
        .map(row => row['lexeme']);

/** A Source with one Sentence, which holds each word once. */
async function addWords({ sources }: Stores, projectId: string, ...found: string[]): Promise<void> {
    const text = found.join('');

    await sources.create({
        ...market(projectId),
        lines: [{ text, sentences: [{ offset: 0, text }] }],
        words: found.map(lexeme => ({
            kind: 'lexeme',
            lexeme,
            lexemeReading: 'ヨミ',
            spelling: lexeme,
            spellingReading: 'ヨミ',
            partOfSpeech: '名詞'
        })),
        occurrences: Int32Array.from(found.flatMap((_, at) => [0, at, 1, at]))
    });
}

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

        await store.delete({ id: gone.id });
        await store.delete({ id: gone.id });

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

            await projects.delete({ id });

            await expect(projects.list()).resolves.toEqual([]);
            await expect(sources.create(market(id))).rejects.toThrow('source.projectGone');
            expect(left(db)).toBe(2);
        }
        using db = await openDatabase({ dataDir, now: () => 100 });
        createStores(db, () => 100);

        await expect.poll(() => left(db)).toBe(0);
    });

    it('takes the untouched words of a deleted Project along when asked, also after a restart', async ({
        dataDir
    }) => {
        {
            using db = await openDatabase({ dataDir, now: () => 100 });
            const stores = createStores(db, () => 100);
            const { id } = await stores.projects.create({ name: 'Starfall' });
            const { id: other } = await stores.projects.create({ name: 'Lyrics' });
            const { id: kept } = await stores.projects.create({ name: 'Poems' });
            await addWords(stores, id, '朝', '昼', '夜', '雪', '雨');
            await addWords(stores, id, '朝');
            await addWords(stores, other, '昼');
            await addWords(stores, kept, '風', '雨');
            await stores.words.setKnown({ ids: [3], known: true });
            db.exec("INSERT INTO user_words (text, word_id, promoted) VALUES ('雪', 4, 0)");
            await expect(stores.projects.untouchedWords(id)).resolves.toBe(1);

            // The words of a Project that goes without the option stay, though nothing has them any more.
            await stores.projects.delete({ id: kept });
            await expect(stores.projects.untouchedWords(id)).resolves.toBe(2);
            await stores.projects.delete({ id, untouchedWords: true });
            // Does not take the choice back.
            await stores.projects.delete({ id });
            expect(lexemes(db)).toHaveLength(6);
        }
        using db = await openDatabase({ dataDir, now: () => 100 });
        createStores(db, () => 100);

        await expect.poll(() => left(db)).toBe(2);
        expect(lexemes(db)).toEqual(['昼', '夜', '雪', '風']);
        expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
    });

    it('keeps a word that the learner wrote about or corrected', async ({ dataDir }) => {
        using db = await openDatabase({ dataDir, now: () => 100 });
        const stores = createStores(db, () => 100);
        const { id } = await stores.projects.create({ name: 'Starfall' });
        await addWords(stores, id, '朝', '昼', '夜', '雪');
        await stores.words.edit({ id: 1, translation: 'morning' });
        await stores.words.edit({ id: 2, note: 'noon' });
        await stores.words.edit({ id: 3, partsOfSpeech: ['adverb'] });

        await expect(stores.projects.untouchedWords(id)).resolves.toBe(1);
        await stores.projects.delete({ id, untouchedWords: true });
        await expect.poll(() => left(db)).toBe(0);
        expect(lexemes(db)).toEqual(['朝', '昼', '夜']);
    });

    it('keeps the words of a Project that goes without them while another clean-up runs', async ({
        dataDir
    }) => {
        using db = await openDatabase({ dataDir, now: () => 100 });
        const stores = createStores(db, () => 100);
        const { id: first } = await stores.projects.create({ name: 'Starfall' });
        const { id: second } = await stores.projects.create({ name: 'Lyrics' });
        await addWords(stores, first, '朝', '昼');
        await addWords(stores, first, '朝');
        await addWords(stores, second, '朝', '夜');

        await stores.projects.delete({ id: first, untouchedWords: true });
        await stores.projects.delete({ id: second });

        await expect.poll(() => left(db)).toBe(0);
        expect(lexemes(db)).toEqual(['朝', '夜']);
    });

    it('takes every untouched word along, however many there are', async ({ dataDir }) => {
        using db = await openDatabase({ dataDir, now: () => 100 });
        const stores = createStores(db, () => 100);
        const { id } = await stores.projects.create({ name: 'Starfall' });
        const words = Array.from({ length: 1100 }, (_, at) => String.fromCodePoint(0x4e00 + at));
        await addWords(stores, id, ...words);
        await expect(stores.projects.untouchedWords(id)).resolves.toBe(1100);

        await stores.projects.delete({ id, untouchedWords: true });

        await expect.poll(() => left(db)).toBe(0);
        expect(lexemes(db)).toEqual([]);
    });

    it('logs a clean-up that fails, and the next start finishes it', async ({ dataDir }) => {
        const error = vi.fn<Logger['error']>();
        const log: Logger = {
            info: () => undefined,
            warn: () => undefined,
            error
        };
        using db = await openDatabase({ dataDir, now: () => 100 });
        const stores = createStores(db, () => 100, log);
        const { id } = await stores.projects.create({ name: 'Starfall' });
        await addWords(stores, id, '朝');
        db.exec(
            "CREATE TRIGGER fail BEFORE DELETE ON sources BEGIN SELECT raise(ABORT, 'full'); END"
        );

        await stores.projects.delete({ id });

        await expect(stores.projects.list()).resolves.toEqual([]);
        expect(error).toHaveBeenCalledWith(
            'storage',
            'projects.clean.failed',
            {},
            expect.objectContaining({ message: 'full' })
        );
        db.exec('DROP TRIGGER fail');
        createStores(db, () => 100);
        await expect.poll(() => left(db)).toBe(0);
    });
});
