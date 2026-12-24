import type { DatabaseSync } from 'node:sqlite';

import type { SourceWord } from '@michigo/source';
import { describe, expect, it as base } from 'vitest';

import { openDatabase } from '../open';
import { createStores } from '../stores';
import { dataDir as dataDirFixture, market } from '../test/fixtures';

const it = base.extend('dataDir', dataDirFixture);

const sugoi = (spelling: string, spellingReading: string, partOfSpeech = '形容詞'): SourceWord => ({
    kind: 'lexeme',
    lexeme: '凄い',
    lexemeReading: 'スゴイ',
    spelling,
    spellingReading,
    partOfSpeech
});

const rows = (db: DatabaseSync, sql: string) =>
    db
        .prepare(sql)
        .all()
        .map(row => Object.values(row));

/** Saves one Sentence with these words, one character each. */
async function save(db: DatabaseSync, words: readonly SourceWord[]) {
    const { projects, sources } = createStores(db, () => 100);
    const project = await projects.create({ name: 'Starfall' });
    const text = 'あ'.repeat(words.length);

    return sources.create({
        ...market(project.id),
        lines: [{ text, sentences: [{ offset: 0, text }] }],
        words,
        occurrences: Int32Array.from(words.flatMap((_, index) => [0, index, 1, index]))
    });
}

describe('the words of a Source', () => {
    it('counts each occurrence at its place, and keeps Known across two Sources', async ({
        dataDir
    }) => {
        using db = await openDatabase({ dataDir, now: () => 100 });
        const { projects, sources, words } = createStores(db, () => 100);
        const project = await projects.create({ name: 'Starfall' });
        await sources.create(market(project.id));
        await words.setKnown({ ids: [2, 3, 99], known: true });
        await words.setKnown({ ids: [3], known: false });

        await sources.create(market(project.id));

        expect(rows(db, 'SELECT id, lexeme, known FROM words')).toEqual([
            [1, '朝', 0],
            [2, 'だ', 1],
            [3, '静か', 0]
        ]);
        expect(
            rows(
                db,
                `SELECT s.text, o.offset, o.length, w.lexeme
                FROM occurrences o JOIN sentences s ON s.id = sentence_id
                JOIN words w ON w.id = word_id JOIN lines ON lines.id = line_id
                WHERE source_key = 2`
            )
        ).toEqual([
            ['朝だ。', 0, 1, '朝'],
            ['朝だ。', 1, 1, 'だ'],
            ['静かだ', 0, 2, '静か'],
            ['静かだ', 2, 1, 'だ']
        ]);
    });

    it('keeps every Spelling, reading and Part of speech of one word', async ({ dataDir }) => {
        using db = await openDatabase({ dataDir, now: () => 100 });

        await save(db, [
            sugoi('凄い', 'スゴイ'),
            sugoi('すごい', 'スゴイ'),
            sugoi('凄い', 'スゲー', '感動詞')
        ]);

        expect(rows(db, 'SELECT lexeme, lexeme_reading FROM words')).toEqual([['凄い', 'スゴイ']]);
        expect(rows(db, 'SELECT word_id, text, reading FROM spellings ORDER BY id')).toEqual([
            [1, '凄い', 'スゴイ'],
            [1, 'すごい', 'スゴイ'],
            [1, '凄い', 'スゲー']
        ]);
        expect(rows(db, 'SELECT value FROM parts_of_speech ORDER BY value')).toEqual([
            ['形容詞'],
            ['感動詞']
        ]);
        expect(rows(db, 'SELECT word_id, spelling_id FROM occurrences')).toEqual([
            [1, 1],
            [1, 2],
            [1, 3]
        ]);
    });

    it('never gives the id of a deleted Spelling to another word', async ({ dataDir }) => {
        using db = await openDatabase({ dataDir, now: () => 100 });
        await save(db, [sugoi('凄い', 'スゴイ')]);
        db.exec('DELETE FROM words');

        await save(db, [sugoi('すごい', 'スゴイ')]);

        expect(rows(db, 'SELECT word_id, spelling_id FROM occurrences')).toEqual([
            [null, 1],
            [2, 2]
        ]);
    });

    it('keeps an Unrecognized piece out of the Word Bank, with its text', async ({ dataDir }) => {
        using db = await openDatabase({ dataDir, now: () => 100 });

        await save(db, [
            { kind: 'unrecognized', text: 'ネーリエ', joined: true },
            { kind: 'unrecognized', text: '餽鱻', joined: false }
        ]);

        expect(rows(db, 'SELECT * FROM words')).toEqual([]);
        expect(rows(db, 'SELECT word_id, unrecognized, joined FROM occurrences')).toEqual([
            [null, 'ネーリエ', 1],
            [null, '餽鱻', 0]
        ]);
    });

    it('finds a word of the learner by its text, or none when it was deleted meanwhile', async ({
        dataDir
    }) => {
        using db = await openDatabase({ dataDir, now: () => 100 });
        db.exec(`
            INSERT INTO words (created_at, search_key, reading_key) VALUES (1, 'まほうつかい', 'まほうつかい');
            INSERT INTO spellings (word_id, text, reading) VALUES (1, '魔法使い', 'マホウツカイ');
            INSERT INTO user_words VALUES ('魔法使い', 1, 0)
        `);

        await save(db, [
            { kind: 'userWord', text: '魔法使い' },
            { kind: 'userWord', text: '気がする' }
        ]);

        await expect(createStores(db, () => 100).words.userWords()).resolves.toEqual({
            texts: ['魔法使い'],
            revision: 1
        });
        expect(rows(db, 'SELECT word_id, spelling_id, unrecognized FROM occurrences')).toEqual([
            [1, 1, null],
            [null, null, '気がする']
        ]);
        expect(rows(db, 'SELECT * FROM pieces')).toEqual([['気がする', '気がする']]);
    });

    it.for([
        ['a Sentence', [9, 0, 1, 0]],
        ['a word', [0, 0, 1, 9]]
    ] as const)('refuses an occurrence of %s that is missing', async ([, place], { dataDir }) => {
        using db = await openDatabase({ dataDir, now: () => 100 });
        const { projects, sources } = createStores(db, () => 100);
        const project = await projects.create({ name: 'Starfall' });

        await expect(
            sources.create({ ...market(project.id), occurrences: Int32Array.from(place) })
        ).rejects.toThrow(RangeError);
        expect(rows(db, 'SELECT * FROM words')).toEqual([]);
    });
});
