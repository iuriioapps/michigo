import type { DatabaseSync } from 'node:sqlite';

import type { NewSource, SourceWord } from '@michigo/source';
import { describe, expect, it as base } from 'vitest';

import { seedLibrary } from '../fixtures/library';
import { openDatabase } from '../open';
import { type Stores, createStores } from '../stores';
import { dataDir as dataDirFixture } from '../test/fixtures';

const it = base.extend('dataDir', dataDirFixture);

/** A Source with one Sentence, in which `ア*` is an Unrecognized piece and any other text a word. */
const source = (projectId: string, text: string): NewSource => {
    const pieces = text.split(' ');
    const texts = [...new Set(pieces)];

    return {
        projectId,
        title: '市場',
        input: { content: text },
        pipelineVersion: 1,
        userWordsRevision: 0,
        format: 'text',
        lines: [{ text, sentences: [{ offset: 0, text }] }],
        words: texts.map((piece): SourceWord =>
            piece.startsWith('ア')
                ? { kind: 'unrecognized', text: piece, joined: false }
                : {
                      kind: 'lexeme',
                      lexeme: piece,
                      lexemeReading: 'カナ',
                      spelling: piece,
                      spellingReading: 'カナ',
                      partOfSpeech: '名詞'
                  }
        ),
        occurrences: Int32Array.from(
            pieces.flatMap((piece, at) => [0, at * 2, 1, texts.indexOf(piece)])
        )
    };
};

const open = async (dataDir: string) => {
    const db = await openDatabase({ dataDir, now: () => 100 });
    const stores = createStores(db, () => 100);
    const { id } = await stores.projects.create({ name: 'Starfall' });

    return { db, id, ...stores };
};

const wordId = (db: DatabaseSync, text: string) =>
    Number(db.prepare('SELECT id FROM words WHERE lexeme = ?').get(text)?.['id']);

describe('createCoverageStore', () => {
    it('counts the occurrences whose word is Known, and an Unrecognized piece as unknown', async ({
        dataDir
    }) => {
        const { db, id, coverage, sources, words } = await open(dataDir);
        using _ = db;
        const { id: sourceId } = await sources.create(source(id, '朝 朝 朝 夜 ア1 ア1 ア2 雪'));
        await words.setKnown({ ids: [wordId(db, '朝')], known: true });

        const expected = {
            percent: 37.5,
            words: 5,
            knownWords: 1,
            unrecognized: 2,
            // Three are known of 8, and 7.6 are the target: 2 of ア1, then one of each other word.
            gapWords: 4,
            target: 95,
            targetSetOn: 'global'
        };
        await expect(coverage.ofSource(sourceId)).resolves.toEqual(expected);
        await expect(coverage.ofProject(id)).resolves.toEqual({
            ...expected,
            sources: 1,
            counting: 'pooled'
        });
        await expect(coverage.inProject(id)).resolves.toEqual([{ ...expected, id: sourceId }]);
    });

    it('counts a Project as one text, or as the average of its Sources', async ({ dataDir }) => {
        const { db, id, coverage, sources, words } = await open(dataDir);
        using _ = db;
        await sources.create(source(id, '朝 朝 朝 夜 夜 夜 夜 夜'));
        await sources.create(source(id, '朝 雪'));
        await words.setKnown({ ids: [wordId(db, '朝')], known: true });
        await coverage.setOptions({ projectId: id, target: 70 });

        // 4 of 10. 夜 brings it to 9.
        await expect(coverage.ofProject(id)).resolves.toMatchObject({
            percent: 40,
            gapWords: 1,
            targetSetOn: 'project'
        });

        await coverage.setOptions({ projectId: id, counting: 'average' });

        // 3 of 8 and 1 of 2. 夜 is more frequent, and brings the average to 75%.
        await expect(coverage.ofProject(id)).resolves.toMatchObject({
            percent: 43.75,
            gapWords: 1,
            counting: 'average',
            target: 70
        });
        await coverage.setOptions({ projectId: id, target: 76 });
        await expect(coverage.ofProject(id)).resolves.toMatchObject({ gapWords: 2 });
    });

    it('takes the target of the settings until the Project has its own', async ({ dataDir }) => {
        const { db, id, coverage, settings, sources } = await open(dataDir);
        using _ = db;
        const { id: sourceId } = await sources.create(source(id, '朝'));
        await settings.set({ coverageTarget: 80 });
        const target = async () => {
            const { target: value, targetSetOn } = await coverage.ofSource(sourceId);

            return [value, targetSetOn];
        };

        await expect(target()).resolves.toEqual([80, 'global']);
        await coverage.setOptions({ projectId: id, target: 90 });
        await expect(target()).resolves.toEqual([90, 'project']);
        await coverage.setOptions({ projectId: id, target: null });
        await expect(target()).resolves.toEqual([80, 'global']);
    });

    it.for(['pooled', 'average'] as const)(
        'has no Gap words when every word is Known, %s',
        async (counting, { dataDir }) => {
            const { db, id, coverage, sources, words } = await open(dataDir);
            using _ = db;
            // Sevenths and thirds, whose sums are not exact.
            await sources.create(source(id, '朝 夜 雪 雨 風 雲 星'));
            await sources.create(source(id, '朝 夜 雪'));
            await coverage.setOptions({ projectId: id, counting, target: 100 });
            await words.setKnown({ ids: [1, 2, 3, 4, 5, 6, 7], known: true });

            await expect(coverage.ofProject(id)).resolves.toMatchObject({
                percent: 100,
                gapWords: 0
            });
        }
    );

    it('ranks the words of an average by Occurrences, then by the first appearance', async ({
        dataDir
    }) => {
        const { db, id, coverage, sources } = await open(dataDir);
        using _ = db;
        // 夜 stands twice, with a share of 1/6 + 1/2. 雪, 雨 and 風 stand once: 1/6, 1/6 and 1/2.
        await sources.create(source(id, 'ア1 ア1 ア1 夜 雪 雨'));
        await sources.create(source(id, '夜 風'));
        await coverage.setOptions({ projectId: id, counting: 'average' });
        const gapWords = async (target: number) => {
            await coverage.setOptions({ projectId: id, target });

            return (await coverage.ofProject(id)).gapWords;
        };

        // After ア1 25%, 夜 58.3%, 雪 66.7%, 雨 75%, 風 100%.
        expect([
            await gapWords(25),
            await gapWords(26),
            await gapWords(58),
            await gapWords(59),
            await gapWords(67),
            await gapWords(75),
            await gapWords(76)
        ]).toEqual([1, 2, 2, 3, 4, 4, 5]);
    });

    it('says the same with the percent and the Gap words where the target is just reached', async ({
        dataDir
    }) => {
        const { db, id, coverage, sources, words } = await open(dataDir);
        using _ = db;
        // 60% and 70%, whose average is 64.99999999999999 in floating point.
        await sources.create(source(id, '朝 朝 朝 夜 夜'));
        await sources.create(source(id, '朝 朝 朝 朝 朝 朝 朝 夜 夜 夜'));
        await words.setKnown({ ids: [wordId(db, '朝')], known: true });
        await coverage.setOptions({ projectId: id, counting: 'average', target: 65 });

        await expect(coverage.ofProject(id)).resolves.toMatchObject({ percent: 65, gapWords: 0 });
    });

    it('is empty for a Project without Sources, and names one that is gone', async ({
        dataDir
    }) => {
        const { db, id, coverage, projects, sources } = await open(dataDir);
        using _ = db;

        await expect(coverage.ofProject(id)).resolves.toMatchObject({
            percent: 0,
            words: 0,
            gapWords: 0,
            sources: 0
        });
        await sources.create(source(id, '夜'));
        // The delete removes one Source at once, and this one later.
        const { id: sourceId } = await sources.create(source(id, '朝'));
        await projects.delete({ id });
        await expect(coverage.ofProject(id)).rejects.toThrow('project.notFound');
        await expect(coverage.ofSource(sourceId)).rejects.toThrow('source.notFound');
    });

    it('is zero for a Source without a word', async ({ dataDir }) => {
        const { db, id, coverage, sources } = await open(dataDir);
        using _ = db;
        const empty = { ...source(id, '。'), words: [], occurrences: new Int32Array() };
        const { id: sourceId } = await sources.create(empty);

        await expect(coverage.ofSource(sourceId)).resolves.toMatchObject({ percent: 0, words: 0 });
        await expect(coverage.inProject(id)).resolves.toMatchObject([{ percent: 0 }]);
        await expect(coverage.ofProject(id)).resolves.toMatchObject({ percent: 0, sources: 1 });
    });

    it('keeps the counts right through every change', async ({ dataDir }) => {
        const { db, id, projects, words, ...stores } = await open(dataDir);
        using _ = db;
        const all: Stores = { projects, words, ...stores };
        const size = { sources: 5, words: 60, sentencesPerSource: 12 };
        const other = await seedLibrary(all, size);
        await stores.sources.create(source(id, '朝 朝 ア1 夜'));
        // Twice Known counts once.
        await words.setKnown({ ids: [1, 2, 3, 3], known: true });
        await words.setKnown({ ids: [2, 6], known: false });

        const rows = (sql: string) =>
            db
                .prepare(sql)
                .all()
                .map(row => Object.values(row));
        const joined = `sources JOIN lines ON source_key = key JOIN sentences ON line_id = lines.id
            JOIN occurrences ON sentence_id = sentences.id LEFT JOIN words ON words.id = word_id`;
        const check = () => {
            expect(rows('SELECT * FROM source_counts ORDER BY 1')).toEqual(
                rows(`SELECT key, count(*), sum(ifnull(known, 0)),
                    count(DISTINCT ifnull(word_id, unrecognized)),
                    count(DISTINCT CASE WHEN known THEN word_id END),
                    count(DISTINCT unrecognized) FROM ${joined} GROUP BY key`)
            );
            expect(
                rows('SELECT * FROM source_unknown WHERE words <> 0 ORDER BY source_key, count')
            ).toEqual(
                rows(`SELECT key, n, count(*) FROM (
                    SELECT key, count(*) AS n FROM ${joined} WHERE ifnull(known, 0) = 0
                    GROUP BY key, word_id, unrecognized
                ) GROUP BY key, n ORDER BY key, n`)
            );
            expect(rows('SELECT * FROM source_words')).toEqual(
                rows(`SELECT word_id, key, count(*) FROM ${joined}
                    WHERE word_id IS NOT NULL GROUP BY 1, 2`)
            );
            expect(rows('SELECT id, count FROM spellings WHERE count <> 0 ORDER BY id')).toEqual(
                rows(`SELECT spelling_id, count(*) FROM ${joined}
                    WHERE spelling_id IS NOT NULL GROUP BY 1 ORDER BY 1`)
            );
        };

        check();
        // Each Gap word of a Source, counted one by one.
        for (const { id: sourceId, gapWords, percent } of await stores.coverage.inProject(other)) {
            const counts = rows(`SELECT count(*) FROM ${joined}
                WHERE sources.id = '${sourceId}' AND ifnull(known, 0) = 0
                GROUP BY word_id, unrecognized ORDER BY 1 DESC`).map(([count]) => Number(count));
            const total = size.sentencesPerSource * 5;
            let known = Math.round((percent * total) / 100);
            let expected = 0;
            while (known * 100 < 95 * total) {
                known += counts[expected] ?? Infinity;
                expected += 1;
            }
            expect(gapWords).toBe(expected);
        }
        expect(
            rows(`SELECT project_id, word_id, unrecognized, count, sources
                FROM project_words ORDER BY 1, 2`)
        ).toEqual(
            rows(`SELECT project_id, ifnull(word_id, 0), ifnull(unrecognized, ''), count(*),
                count(DISTINCT key) FROM ${joined} GROUP BY 1, 2, 3 ORDER BY 1, 2`)
        );
        await projects.delete({ id: other });
        await expect.poll(() => rows('SELECT count(*) FROM projects')).toEqual([[1]]);
        check();
        expect(rows('SELECT DISTINCT project_id FROM project_words')).toEqual([[id]]);
    });
});
