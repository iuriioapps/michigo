import type { DatabaseSync } from 'node:sqlite';

import type { WordQuery } from '@michigo/core/schemas';
import type { NewSource, SourceWord } from '@michigo/source';
import { describe, expect, it as base, vi } from 'vitest';

import { openDatabase } from '../open';
import { createStores } from '../stores';
import { dataDir as dataDirFixture } from '../test/fixtures';

const it = base.extend('dataDir', dataDirFixture);

const readings = new Map([
    ['朝', 'アサ'],
    ['夜', 'ヨル'],
    ['海', 'ウミ'],
    ['山', 'ヤマ']
]);
const spelled = (text: string): SourceWord => {
    // みんな and 皆 are one word.
    const lexeme = text === 'みんな' ? '皆' : text;
    const reading = readings.get(text) ?? 'ミンナ';

    return text.startsWith('ア')
        ? { kind: 'unrecognized', text, joined: false }
        : {
              kind: 'lexeme',
              lexeme,
              lexemeReading: reading,
              spelling: text,
              spellingReading: reading,
              partOfSpeech: '名詞'
          };
};

/** A Source with one Sentence. A piece that starts with ア is Unrecognized. */
const source = (projectId: string, text: string, groupId?: string): NewSource => {
    const pieces = text.split(' ');
    const texts = [...new Set(pieces)];

    return {
        projectId,
        groupId,
        title: text,
        input: { content: text },
        pipelineVersion: 1,
        userWordsRevision: 0,
        format: 'text',
        lines: [{ text, sentences: [{ offset: 0, text }] }],
        words: texts.map(spelled),
        occurrences: Int32Array.from(
            pieces.flatMap((piece, at) => [0, at * 2, 1, texts.indexOf(piece)])
        )
    };
};

/** A word whose Spelling can be read another way. */
const readAs = (spelling: string, lexemeReading: string, spellingReading: string) =>
    ({
        kind: 'lexeme',
        lexeme: spelling,
        lexemeReading,
        spelling,
        spellingReading,
        partOfSpeech: '名詞'
    }) as const;

/** A Project with 夜 5, 朝 4 (Known), ア1 2, 皆 3 as みんな and 皆, 海 1 and 山 1. */
const open = async (dataDir: string) => {
    const db = await openDatabase({ dataDir, now: () => 100 });
    const stores = createStores(db, () => 100);
    const { id } = await stores.projects.create({ name: 'Starfall' });
    const other = await stores.projects.create({ name: 'Moonrise' });
    const { id: spring } = await stores.groups.create({ projectId: id, name: '春' });
    const { id: first } = await stores.sources.create(
        source(id, '山 朝 朝 夜 夜 夜 ア1 皆 海', spring)
    );
    await stores.sources.create(source(id, '夜 夜 朝 朝 みんな みんな ア1'));
    await stores.sources.create(source(other.id, '海 海 海'));
    const morning = Number(db.prepare("SELECT id FROM words WHERE lexeme = '朝'").get()?.['id']);
    await stores.words.setKnown({ ids: [morning], known: true });
    const list = (query: Partial<WordQuery> = {}) =>
        stores.words.list({
            scope: { kind: 'project', id },
            known: 'all',
            sort: { by: 'occurrences', desc: true },
            offset: 0,
            limit: 100,
            ...query
        });
    const texts = async (query?: Partial<WordQuery>) =>
        (await list(query)).rows.map(({ text }) => text).join(' ');

    return { db, id, spring, first, list, texts, ...stores };
};

/** 夜 is a noun and an adverb, 朝 a noun, 山 a verb, 海 a Compound without a class. */
const classify = (db: DatabaseSync) => {
    db.exec(`
        DELETE FROM parts_of_speech;
        INSERT INTO parts_of_speech SELECT id, column2 FROM words JOIN (
            VALUES ('夜', '名詞-普通名詞-一般'), ('夜', '名詞-普通名詞-副詞可能'), ('夜', '副詞'),
                ('朝', '名詞-普通名詞-一般'), ('山', '動詞-一般'), ('皆', '名詞-固有名詞-一般')
        ) AS given ON lexeme = column1;
        INSERT INTO user_words (text, word_id, promoted) SELECT '海', id, 0 FROM words WHERE lexeme = '海';
    `);
};

describe('the list of words', () => {
    it('counts each word of a Project under its most frequent Spelling', async ({ dataDir }) => {
        const { db, list } = await open(dataDir);
        using _ = db;

        const { rows, ...counts } = await list();

        expect(counts).toEqual({ total: 6, unrecognized: 1 });
        const word = { wordId: expect.any(Number), known: false, occurrences: 1, sources: 1 };
        expect(rows).toEqual([
            { ...word, text: '夜', reading: 'ヨル', occurrences: 5, sources: 2 },
            { ...word, text: '朝', reading: 'アサ', occurrences: 4, sources: 2, known: true },
            { ...word, text: 'みんな', reading: 'ミンナ', occurrences: 3, sources: 2 },
            { text: 'ア1', occurrences: 2, sources: 2, known: false },
            // Both occur once, so the one that appears first comes first.
            { ...word, text: '山', reading: 'ヤマ' },
            { ...word, text: '海', reading: 'ウミ' }
        ]);
    });

    it('is as narrow as its Scope', async ({ dataDir }) => {
        const { db, spring, first, texts } = await open(dataDir);
        using _ = db;

        for (const scope of [
            { kind: 'group', id: spring },
            { kind: 'source', id: first }
        ] as const) {
            await expect(texts({ scope })).resolves.toBe('夜 朝 山 ア1 みんな 海');
        }
        const gone = { kind: 'group', id: crypto.randomUUID() } as const;
        await expect(texts({ scope: gone })).resolves.toBe('');
        await expect(texts({ scope: gone, known: 'gap' })).rejects.toThrow('source.groupGone');
    });

    it('has every word of every Project in the Word Bank', async ({ dataDir }) => {
        const { db, id, list, words, projects } = await open(dataDir);
        using _ = db;
        const wordBank = {
            scope: { kind: 'wordBank' },
            sort: { by: 'sources', desc: true }
        } as const;
        const counted = async () =>
            (await list(wordBank)).rows.map(
                ({ text, sources, occurrences }) => `${text} ${sources} ${occurrences}`
            );
        await words.make({ kind: 'promoted', text: '魔', reading: 'ま' });

        // 海 is in two Projects. The piece ア1 is no word, and no Source has the new word yet.
        await expect(counted()).resolves.toEqual([
            '夜 2 5',
            '朝 2 4',
            '海 2 4',
            'みんな 2 3',
            '山 1 1',
            '魔 0 0'
        ]);
        await expect(words.count()).resolves.toEqual({ words: 6, known: 1 });
        await expect(list({ ...wordBank, known: 'known' })).resolves.toMatchObject({ total: 1 });
        const view = { scope: wordBank.scope, known: 'all' } as const;
        await expect(
            words.select({ kind: 'delete', view, words: { except: [] } })
        ).resolves.toHaveLength(6);
        await expect(words.filterValues(view)).resolves.toMatchObject({
            kind: [{ value: 'word', count: 6 }]
        });

        // Occurrences are those of a Scope.
        const { csv, count } = await words.exportCsv({ ...view, sort: wordBank.sort });
        expect(count).toBe(6);
        expect(csv).not.toContain('Occurrences');

        // The Sources of a Project that is being deleted do not count, and a Known word stays.
        await projects.delete({ id, untouchedWords: false });
        const after = await counted();
        expect(after).toContain('海 1 3');
        expect(after).toContain('朝 0 0');
        await words.delete([Number((await list(wordBank)).rows[0]?.wordId)]);
        await expect(words.count()).resolves.toMatchObject({ words: 5 });
    });

    it.for([
        ['known', '朝'],
        ['unknown', '夜 みんな ア1 山 海'],
        // 16 occurrences with 4 Known: 80% needs 9 more, which 夜, 皆 and ア1 bring.
        ['gap', '夜 みんな ア1']
    ] as const)('keeps the words that are %s', async ([known, expected], { dataDir }) => {
        const { db, id, coverage, texts } = await open(dataDir);
        using _ = db;
        await coverage.setOptions({ projectId: id, target: 80 });

        await expect(texts({ known })).resolves.toBe(expected);
    });

    it.for([
        ['reading', false, 'ア1 朝 海 みんな 山 夜'],
        ['word', true, '夜 山 みんな 海 朝 ア1'],
        ['sources', false, '山 海 夜 朝 みんな ア1'],
        ['known', true, '朝 夜 みんな ア1 山 海']
    ] as const)('sorts by %s', async ([by, desc, expected], { dataDir }) => {
        const { db, texts } = await open(dataDir);
        using _ = db;

        await expect(texts({ sort: { by, desc } })).resolves.toBe(expected);
    });

    it.for([
        ['アサ', '朝'],
        ['ａ1', ''],
        ['あ', '朝 ア1'],
        ['ﾖﾙ', '夜'],
        // Every Spelling of a word, not only the one on display.
        ['皆', 'みんな'],
        [' 夜\n', '夜'],
        // The end of a Spelling and the start of its reading.
        ['夜よ', ''],
        ['夜\nよ', ''],
        ['%', ''],
        ['  ', '夜 朝 みんな ア1 山 海']
    ] as const)('finds %j', async ([search, expected], { dataDir }) => {
        const { db, texts, words, id } = await open(dataDir);
        using _ = db;

        await expect(texts({ search })).resolves.toBe(expected);
        const ids = await words.select({
            kind: 'delete',
            view: { scope: { kind: 'project', id }, known: 'all', search },
            words: { except: [] }
        });
        expect(ids).toHaveLength(
            expected.split(' ').filter(text => !['', 'ア1'].includes(text)).length
        );
    });

    it('counts the Gap words again after a change', async ({ dataDir }) => {
        const { db, id, coverage, words, texts } = await open(dataDir);
        using _ = db;
        await coverage.setOptions({ projectId: id, target: 80 });
        const ofProject = vi.spyOn(coverage, 'ofProject');

        await expect(texts({ known: 'gap' })).resolves.toBe('夜 みんな ア1');
        await texts({ known: 'gap', search: '夜' });
        expect(ofProject).toHaveBeenCalledTimes(1);
        const { rows } = await words.list({
            scope: { kind: 'project', id },
            known: 'gap',
            sort: { by: 'occurrences', desc: true },
            offset: 0,
            limit: 1
        });
        await words.setKnown({ ids: rows.map(({ wordId = 0 }) => wordId), known: true });

        await expect(texts({ known: 'gap' })).resolves.not.toContain('夜');
        await coverage.setOptions({ projectId: id, target: 1 });
        await expect(texts({ known: 'gap' })).resolves.toBe('');
    });

    it('searches the Gap words without changing which they are', async ({ dataDir }) => {
        const { db, id, coverage, texts } = await open(dataDir);
        using _ = db;
        await coverage.setOptions({ projectId: id, target: 80 });

        await expect(texts({ known: 'gap', search: 'みんな' })).resolves.toBe('みんな');
        await expect(texts({ known: 'gap', search: '海' })).resolves.toBe('');
    });

    it('goes by the reading of the word too, in any kana', async ({ dataDir }) => {
        const { db, id, sources, texts } = await open(dataDir);
        using _ = db;
        await sources.create({
            ...source(id, '日本 庭'),
            words: [readAs('日本', 'ニッポン', 'ニホン'), readAs('庭', 'にわ', 'にわ')]
        });

        await expect(texts({ search: 'にっぽん' })).resolves.toBe('日本');
        await expect(texts({ search: 'にほん' })).resolves.toBe('日本');
        await expect(texts({ sort: { by: 'reading', desc: false } })).resolves.toBe(
            'ア1 朝 海 日本 庭 みんな 山 夜'
        );
    });

    it('forgets a piece that no Source has any more', async ({ dataDir }) => {
        const { db, id, sources } = await open(dataDir);
        const pieces = 'SELECT count(*) AS count FROM pieces';
        expect(db.prepare(pieces).get()).toEqual({ count: 1 });
        for (const { id: sourceId } of await sources.list(id)) {
            await sources.delete({ id: sourceId });
        }
        db.close();

        using again = await openDatabase({ dataDir, now: () => 100 });
        createStores(again, () => 100);

        expect(again.prepare(pieces).get()).toEqual({ count: 0 });
    });

    it.for<[Partial<WordQuery>, string]>([
        [{ partOfSpeech: ['noun'] }, '夜 朝'],
        // OR inside a filter, and the pieces have no class.
        [{ partOfSpeech: ['noun', 'verb'] }, '夜 朝 山'],
        [{ partOfSpeech: ['name'] }, 'みんな'],
        [{ kind: ['compound', 'unrecognized'] }, 'ア1 海'],
        [{ kind: ['word'] }, '夜 朝 みんな 山'],
        // AND between filters, the search and the Known value.
        [{ partOfSpeech: ['noun', 'verb'], search: 'やま' }, '山'],
        [{ partOfSpeech: ['noun'], kind: ['compound'] }, ''],
        [{ partOfSpeech: ['noun'], known: 'known' }, '朝'],
        // 夜, 皆 and ア1 are the Gap words, whatever the filter hides.
        [{ kind: ['word'], known: 'gap' }, '夜 みんな']
    ])('filters by %j', async ([filter, expected], { dataDir }) => {
        const { db, id, coverage, texts } = await open(dataDir);
        using _ = db;
        await coverage.setOptions({ projectId: id, target: 80 });
        classify(db);

        await expect(texts(filter)).resolves.toBe(expected);
    });

    it('exports all words of a view, in its order and with its filters', async ({ dataDir }) => {
        const { db, id, coverage, words } = await open(dataDir);
        using _ = db;
        await coverage.setOptions({ projectId: id, target: 80 });
        classify(db);
        const view = {
            scope: { kind: 'project', id },
            known: 'all',
            sort: { by: 'occurrences', desc: false }
        } as const;
        const exported = async (query: Partial<WordQuery>) => {
            const { csv, count } = await words.exportCsv({ ...view, ...query });
            const lines = csv.trimEnd().split('\r\n').slice(1);
            expect(lines).toHaveLength(count);

            return lines.map(line => line.replaceAll(/,+/g, ' '));
        };

        await expect(exported({})).resolves.toEqual([
            '山 やま No 動詞-一般 1',
            '海 うみ No 1',
            'ア1 No 2',
            'みんな みんな No 名詞-固有名詞-一般 3',
            '朝 あさ Yes 名詞-普通名詞-一般 4',
            '夜 よる No 副詞;名詞-普通名詞-一般;名詞-普通名詞-副詞可能 5'
        ]);
        await expect(
            exported({ known: 'gap', kind: ['word'], sort: { by: 'occurrences', desc: true } })
        ).resolves.toEqual([
            '夜 よる No 副詞;名詞-普通名詞-一般;名詞-普通名詞-副詞可能 5',
            'みんな みんな No 名詞-固有名詞-一般 3'
        ]);
        await expect(exported({ search: 'nothing' })).resolves.toEqual([]);
    });

    it('has a promoted piece as a word once its Sources are read again', async ({ dataDir }) => {
        const { db, id, sources, words, list } = await open(dataDir);
        using _ = db;
        const outdated = () => sources.outdated({ projectId: id, pipelineVersion: 1 });
        await expect(outdated()).resolves.toEqual([]);

        const wordId = await words.make({ kind: 'promoted', text: 'ア1', reading: 'あいち' });
        await expect(words.make({ kind: 'promoted', text: 'ア1', reading: '' })).resolves.toBe(
            wordId
        );
        await expect(words.get(wordId)).resolves.toMatchObject({
            kind: 'promoted',
            known: false,
            spellings: [{ text: 'ア1', reading: 'あいち' }],
            partsOfSpeech: ['noun']
        });

        const { revision } = await words.userWords();
        for (const sourceId of await outdated()) {
            const { source: read } = await sources.read(sourceId);
            const again = source(id, read.title);
            await sources.readAgain({
                id: sourceId,
                reading: {
                    ...again,
                    userWordsRevision: revision,
                    words: again.words.map(word =>
                        word.kind === 'unrecognized' ? { kind: 'userWord', text: word.text } : word
                    )
                }
            });
        }

        // Both Sources had it, and it is a word like the others.
        await expect(outdated()).resolves.toEqual([]);
        const { rows, unrecognized } = await list({ search: 'あいち', kind: ['word'] });
        expect(rows).toMatchObject([{ wordId, text: 'ア1', occurrences: 2, sources: 2 }]);
        expect(unrecognized).toBe(0);
        await expect(
            words.filterValues({ scope: { kind: 'project', id }, known: 'all' })
        ).resolves.toMatchObject({ kind: [{ value: 'word', count: 6 }] });

        // Its text finds it in any width, and a new reading takes the place of the old one.
        const found = async (search: string) => (await list({ search })).rows.length;
        await expect(found('ｱ1')).resolves.toBe(1);
        await words.edit({ id: wordId, reading: 'ワン' });
        await expect(Promise.all(['ｱ1', 'わん', 'あいち'].map(found))).resolves.toEqual([1, 1, 0]);

        // Without its word, the piece is Unrecognized again.
        await words.delete([wordId]);
        await expect(words.get(wordId)).rejects.toThrow('word.notFound');
        await expect(outdated()).resolves.toHaveLength(2);
    });

    it('counts the values of each filter by everything else', async ({ dataDir }) => {
        const { db, id, words } = await open(dataDir);
        using _ = db;
        classify(db);
        const scope = { kind: 'project', id } as const;

        await expect(words.filterValues({ scope, known: 'all' })).resolves.toEqual({
            // A word counts once in a class.
            partOfSpeech: [
                { value: 'noun', count: 2 },
                { value: 'name', count: 1 },
                { value: 'verb', count: 1 },
                { value: 'adverb', count: 1 }
            ],
            kind: [
                { value: 'word', count: 4 },
                { value: 'compound', count: 1 },
                { value: 'unrecognized', count: 1 }
            ]
        });
        await expect(
            words.filterValues({ scope, known: 'unknown', partOfSpeech: ['noun'], kind: ['word'] })
        ).resolves.toEqual({
            partOfSpeech: [
                { value: 'noun', count: 1 },
                { value: 'name', count: 1 },
                { value: 'verb', count: 1 },
                { value: 'adverb', count: 1 }
            ],
            kind: [{ value: 'word', count: 1 }]
        });
        // The Kind filter leaves 海, which has no class here.
        await expect(
            words.filterValues({ scope, known: 'all', kind: ['compound'] })
        ).resolves.toMatchObject({ partOfSpeech: [] });
        await expect(words.filterValues({ scope, known: 'all', search: 'やま' })).resolves.toEqual({
            partOfSpeech: [{ value: 'verb', count: 1 }],
            kind: [{ value: 'word', count: 1 }]
        });
    });

    it('counts the values among the Gap words of the Scope', async ({ dataDir }) => {
        const { db, id, coverage, sources, words } = await open(dataDir);
        using _ = db;
        await coverage.setOptions({ projectId: id, target: 80 });
        classify(db);
        const kinds = async (scope: WordQuery['scope']) => {
            const { kind } = await words.filterValues({ scope, known: 'gap' });

            return kind.map(({ value, count }) => `${value} ${String(count)}`).join(', ');
        };
        const first = (await sources.list(id)).find(({ title }) => title.startsWith('山'));

        await expect(kinds({ kind: 'project', id })).resolves.toBe('word 2, unrecognized 1');
        // Another Scope has Gap words of its own, though nothing changed between the two reads.
        const { gapWords } = await coverage.ofSource(first?.id ?? '');
        expect(gapWords).not.toBe(3);
        const ofSource = await words.filterValues({
            scope: { kind: 'source', id: first?.id ?? '' },
            known: 'gap'
        });
        expect(ofSource.kind.reduce((sum, { count }) => sum + count, 0)).toBe(gapWords);
    });

    it('gives one window, and sorts the Gap words without changing which they are', async ({
        dataDir
    }) => {
        const { db, id, coverage, list, texts } = await open(dataDir);
        using _ = db;
        await coverage.setOptions({ projectId: id, target: 80 });

        const { rows, total } = await list({ offset: 4, limit: 1 });
        expect([rows[0]?.text, rows.length, total]).toEqual(['山', 1, 6]);
        await expect(list({ offset: 100 })).resolves.toEqual({
            rows: [],
            total: 6,
            unrecognized: 1
        });
        await expect(
            texts({ known: 'gap', sort: { by: 'occurrences', desc: false }, limit: 2 })
        ).resolves.toBe('ア1 みんな');
    });

    it.for([
        ['known', 'all', { except: [] }, '夜 皆 海 山'],
        ['known', 'gap', { except: [] }, '夜 皆'],
        ['unknown', 'all', { except: [] }, '朝'],
        ['delete', 'all', { except: ['夜'] }, '朝 皆 海 山'],
        ['known', 'all', { ids: ['朝', '海'] }, '海'],
        ['delete', 'all', { ids: ['朝', '海', 'gone'] }, '朝 海'],
        // 朝 has left the view since the learner selected it.
        ['delete', 'unknown', { ids: ['朝', '海'] }, '海']
    ] as const)('selects for %s in %s the words %j', async (row, { dataDir }) => {
        const [kind, known, words, expected] = row;
        const { db, id, coverage, words: store } = await open(dataDir);
        using _ = db;
        await coverage.setOptions({ projectId: id, target: 80 });
        const idOf = (lexeme: string) =>
            Number(db.prepare('SELECT id FROM words WHERE lexeme = ?').get(lexeme)?.['id'] ?? 999);

        const ids = await store.select({
            kind,
            view: { scope: { kind: 'project', id }, known },
            words:
                'ids' in words ? { ids: words.ids.map(idOf) } : { except: words.except.map(idOf) }
        });

        expect(ids.toSorted((a, b) => a - b)).toEqual(
            expected
                .split(' ')
                .map(idOf)
                .toSorted((a, b) => a - b)
        );
    });
});
