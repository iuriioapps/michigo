import { createHash } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';

import { parseLines } from '@michigo/core/schemas';
import { describe, expect, it as base } from 'vitest';

import { openDatabase } from '../open';
import { createStores } from '../stores';
import { dataDir as dataDirFixture, market } from '../test/fixtures';

/** What a batch knows of a file with this text. */
const file = (text: string) => ({
    size: Buffer.byteLength(text),
    hash: createHash('sha256').update(text).digest('hex')
});

const it = base.extend('dataDir', dataDirFixture);

const count = (db: DatabaseSync, table: string) =>
    db.prepare(`SELECT count(*) AS rows FROM ${table}`).get()?.['rows'];

describe('createSourceStore', () => {
    it('saves a Source with its original, its Lines and its Sentences', async ({ dataDir }) => {
        using db = await openDatabase({ dataDir, now: () => 100 });
        const { projects, sources } = createStores(db, () => 100);
        const project = await projects.create({ name: 'Starfall' });

        const source = await sources.create(market(project.id));

        expect(source).toEqual({
            id: source.id,
            projectId: project.id,
            title: '市場',
            format: 'text',
            fileName: 'market.txt',
            createdAt: 100
        });
        expect({ ...db.prepare('SELECT * FROM sources').get() }).toMatchObject({
            id: source.id,
            pipeline_version: 4,
            file_name: 'market.txt',
            content: new Uint8Array([0xef, 0xbb, 0xbf, 0x31])
        });
        expect(
            db
                .prepare(
                    `SELECT start_ms, end_ms, offset, text
                    FROM lines JOIN sentences ON line_id = lines.id ORDER BY sentences.id`
                )
                .all()
                .map(row => Object.values(row))
        ).toEqual([
            [1000, 2500, 0, '朝だ。'],
            [1000, 2500, 4, '市場へ行く。'],
            [null, null, 0, '静かだ']
        ]);
    });

    it('reads a Source back with the place and the word of each occurrence', async ({
        dataDir
    }) => {
        using db = await openDatabase({ dataDir, now: () => 100 });
        const { projects, sources } = createStores(db, () => 100);
        const project = await projects.create({ name: 'Starfall' });
        await sources.create(market(project.id));
        const source = await sources.create(market(project.id));
        // The word 静か goes, and its occurrence stays.
        db.exec('DELETE FROM words WHERE id = 3');

        const read = await sources.read(source.id);

        expect(read.source).toEqual(source);
        expect(parseLines(read)).toEqual([
            [
                ['朝だ。\n', [0, 1, 1, 1, 1, 1, 2, 2]],
                ['市場へ行く。', []]
            ],
            [['静かだ', [0, 2, 0, 3, 2, 1, 2, 2]]]
        ]);
        await projects.delete({ id: project.id });
        await expect(sources.read(source.id)).rejects.toThrow('source.notFound');
    });

    it('puts a line break only where the text has one', async ({ dataDir }) => {
        using db = await openDatabase({ dataDir, now: () => 100 });
        const { projects, sources } = createStores(db, () => 100);
        const project = await projects.create({ name: 'Starfall' });
        const { id } = await sources.create({
            ...market(project.id),
            occurrences: new Int32Array(),
            lines: [
                {
                    text: '朝だ。静かだ。\n行く。',
                    sentences: [
                        { offset: 0, text: '朝だ。' },
                        { offset: 3, text: '静かだ。' },
                        { offset: 8, text: '行く。' }
                    ]
                }
            ]
        });

        expect(parseLines(await sources.read(id))).toEqual([
            [
                ['朝だ。', []],
                ['静かだ。\n', []],
                ['行く。', []]
            ]
        ]);
    });

    it('lists the Sources of one Project in the order they came', async ({ dataDir }) => {
        using db = await openDatabase({ dataDir, now: () => 100 });
        const times = [1, 2, 300, 200, 200];
        const { projects, sources } = createStores(db, () => times.shift() ?? 0);
        const project = await projects.create({ name: 'Starfall' });
        const other = await projects.create({ name: 'Lyrics' });

        // The clock went back in between.
        const first = await sources.create(market(project.id));
        const last = await sources.create({ ...market(project.id), input: { content: '朝' } });
        await sources.create(market(other.id));

        await expect(sources.list(project.id)).resolves.toEqual([first, last]);
    });

    it('finds the files that a Project already holds by their bytes', async ({ dataDir }) => {
        using db = await openDatabase({ dataDir, now: () => 100 });
        const { projects, sources } = createStores(db, () => 100);
        const project = await projects.create({ name: 'Starfall' });
        const other = await projects.create({ name: 'Lyrics' });
        await sources.create({ ...market(project.id), input: { content: Buffer.from('朝') } });
        await sources.create({ ...market(project.id), input: { content: '昼' } });
        await sources.create({ ...market(other.id), input: { content: Buffer.from('夜') } });

        // 昼 is a pasted text, and 夜 is in another Project.
        await expect(
            sources.imported({ projectId: project.id, files: ['朝', '昼', '夜'].map(file) })
        ).resolves.toEqual([file('朝').hash]);
    });

    it('reads a Source again, and keeps its Known words and its place', async ({ dataDir }) => {
        using db = await openDatabase({ dataDir, now: () => 100 });
        const { coverage, projects, sources, words } = createStores(db, () => 100);
        const { id: projectId } = await projects.create({ name: 'Starfall' });
        const { id } = await sources.create(market(projectId));
        await sources.create(market(projectId));
        const [first] = db.prepare('SELECT id FROM words ORDER BY id').all();
        await words.setKnown({ ids: [Number(first?.['id'])], known: true });
        const before = [await coverage.ofProject(projectId), await coverage.inProject(projectId)];
        const text = await sources.read(id);

        await expect(sources.outdated({ projectId, pipelineVersion: 1 })).resolves.toEqual([]);
        await expect(sources.outdated({ id, pipelineVersion: 9 })).resolves.toEqual([id]);
        await expect(sources.input(id)).resolves.toEqual(market(projectId).input);
        const reading = { ...market(projectId), pipelineVersion: 9 };
        await sources.readAgain({ id, reading });

        // The same reading gives the same text and the same counts.
        await expect(sources.outdated({ id, pipelineVersion: 9 })).resolves.toEqual([]);
        await expect(sources.read(id)).resolves.toEqual(text);
        await expect(coverage.ofProject(projectId)).resolves.toEqual(before[0]);
        await expect(coverage.inProject(projectId)).resolves.toEqual(before[1]);

        // One that finds less.
        await sources.readAgain({ id, reading: { ...reading, occurrences: new Int32Array() } });
        await expect(coverage.ofSource(id)).resolves.toMatchObject({ words: 0 });
        await sources.delete({ id });
        await sources.readAgain({ id, reading });
        await expect(sources.list(projectId)).resolves.toHaveLength(1);
        await expect(sources.input(id)).rejects.toThrow('source.notFound');
    });

    it('names a Source whose text a change in the user dictionary touches', async ({ dataDir }) => {
        using db = await openDatabase({ dataDir, now: () => 100 });
        const { projects, sources, words } = createStores(db, () => 100);
        const { id: projectId } = await projects.create({ name: 'Starfall' });
        const { id } = await sources.create(market(projectId));
        const sentence = String(db.prepare('SELECT text FROM sentences').get()?.['text']);
        const add = (text: string) => {
            const { lastInsertRowid } = db
                .prepare(
                    "INSERT INTO words (lexeme, lexeme_reading, search_key, reading_key, created_at) VALUES (?, ?, '', '', 0)"
                )
                .run(null, text);
            db.prepare('INSERT INTO user_words VALUES (?, ?, 0)').run(text, lastInsertRowid);

            return lastInsertRowid;
        };
        const outdated = () => sources.outdated({ projectId, pipelineVersion: 1 });

        const searchedTo = () =>
            db.prepare('SELECT user_words AS n FROM source_places').get()?.['n'];

        add('海賊');
        await expect(outdated()).resolves.toEqual([]);
        expect(searchedTo()).toBe(1);
        const word = add(sentence.slice(0, 2));
        await expect(outdated()).resolves.toEqual([id]);
        expect(searchedTo()).toBe(1);
        const { revision } = await words.userWords();
        const reading = { ...market(projectId), userWordsRevision: revision };
        await sources.readAgain({ id, reading });
        await expect(outdated()).resolves.toEqual([]);

        // It leaves with its word.
        db.prepare('DELETE FROM words WHERE id = ?').run(word);
        await expect(outdated()).resolves.toEqual([id]);
    });

    it('saves pasted text as text, without a file name', async ({ dataDir }) => {
        using db = await openDatabase({ dataDir, now: () => 100 });
        const { projects, sources } = createStores(db, () => 100);
        const project = await projects.create({ name: 'Starfall' });

        const source = await sources.create({
            ...market(project.id),
            input: { content: '静かだ' }
        });

        expect(source).not.toHaveProperty('fileName', expect.anything());
        expect({ ...db.prepare('SELECT content, file_name FROM sources').get() }).toEqual({
            content: '静かだ',
            file_name: null
        });
    });

    // SQLite itself ends the transaction after some errors, such as a full disk.
    it.for(['FAIL', 'ROLLBACK'])(
        'saves nothing of a Source that ends in a %s',
        async (failure, { dataDir }) => {
            using db = await openDatabase({ dataDir, now: () => 100 });
            const { projects, sources } = createStores(db, () => 100);
            const project = await projects.create({ name: 'Starfall' });
            db.exec(`CREATE TRIGGER full BEFORE INSERT ON sentences WHEN NEW.text = '静かだ'
            BEGIN SELECT RAISE(${failure}, 'full'); END`);

            await expect(sources.create(market(project.id))).rejects.toThrow('full');

            expect(['sources', 'lines', 'sentences'].map(table => count(db, table))).toEqual([
                0, 0, 0
            ]);
            expect(db.isTransaction).toBe(false);
        }
    );

    it('refuses a Project that is gone, and goes with its Project', async ({ dataDir }) => {
        using db = await openDatabase({ dataDir, now: () => 100 });
        const { projects, sources } = createStores(db, () => 100);
        const project = await projects.create({ name: 'Starfall' });
        await sources.create(market(project.id));

        await projects.delete({ id: project.id });

        await expect
            .poll(() => ['sources', 'lines', 'sentences'].map(table => count(db, table)))
            .toEqual([0, 0, 0]);
        await expect(sources.create(market(project.id))).rejects.toThrow('source.projectGone');
    });
});
