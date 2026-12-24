import type { DatabaseSync } from 'node:sqlite';

import type { NewSource } from '@michigo/source';
import { describe, expect, it as base } from 'vitest';

import { openDatabase } from '../open';
import { createStores } from '../stores';
import { dataDir as dataDirFixture } from '../test/fixtures';

const it = base.extend('dataDir', dataDirFixture);

/** A Source with one Sentence. A piece that starts with ア is Unrecognized. */
const source = (projectId: string, text: string, groupId?: string): NewSource => {
    const pieces = text.split(' ');
    const texts = [...new Set(pieces)].filter(piece => piece !== '');

    return {
        projectId,
        groupId,
        title: text,
        input: { content: text },
        pipelineVersion: 1,
        userWordsRevision: 0,
        format: 'text',
        lines: [{ text, sentences: [{ offset: 0, text }] }],
        words: texts.map(piece =>
            piece.startsWith('ア')
                ? { kind: 'unrecognized', text: piece, joined: false }
                : {
                      kind: 'lexeme',
                      lexeme: piece,
                      lexemeReading: 'ヨミ',
                      spelling: piece,
                      spellingReading: 'ヨミ',
                      partOfSpeech: '名詞'
                  }
        ),
        occurrences: Int32Array.from(
            pieces.flatMap((piece, at) =>
                piece === '' ? [] : [0, at * 2, 1, texts.indexOf(piece)]
            )
        )
    };
};

const texts = ['山 朝 朝 夜 夜 夜 ア1 海', '夜 夜 朝 川 ア1', '海 海 川 山'];

/** Two Sources in a group and one without, with 朝 and 海 Known. */
const open = async (dataDir: string, sources: readonly string[]) => {
    const db = await openDatabase({ dataDir, now: () => 100 });
    const stores = createStores(db, () => 100);
    const { id } = await stores.projects.create({ name: 'Starfall' });
    const group = await stores.groups.create({ projectId: id, name: '春' });
    await stores.coverage.setOptions({ projectId: id, counting: 'average', target: 80 });
    for (const [at, text] of sources.entries()) {
        await stores.sources.create(source(id, text, at < 2 ? group.id : undefined));
    }
    const idOf = (lexeme: string) =>
        Number(db.prepare('SELECT id FROM words WHERE lexeme = ?').get(lexeme)?.['id']);

    await stores.words.setKnown({ ids: [idOf('朝'), idOf('海')], known: true });

    return { db, ...stores, projectId: id, groupId: group.id, idOf };
};

/** Every kept count, by the text of the word. */
const countsOf = (db: DatabaseSync) => {
    const NAME = 'ifnull((SELECT text FROM spellings WHERE word_id = o.word_id), unrecognized)';
    const owned = (table: string) =>
        db
            .prepare(
                `SELECT ${NAME} AS text, count, round(share, 9) AS share, sources
                FROM ${table} AS o ORDER BY id`
            )
            .all();

    return {
        project: owned('project_words'),
        group: owned('group_words'),
        sources: db.prepare('SELECT * FROM source_counts ORDER BY source_key').all(),
        unknown: db
            .prepare('SELECT * FROM source_unknown WHERE words <> 0 ORDER BY source_key, count')
            .all(),
        spellings: db.prepare('SELECT text, count FROM spellings ORDER BY text').all()
    };
};

describe('the delete of words', () => {
    it.for([
        ['an unknown word', ['夜']],
        ['a Known word', ['海']],
        ['two words', ['朝', '山']]
    ] as const)('counts as if %s was never there', async ([, gone], { dataDir }) => {
        const { db, words, idOf } = await open(`${dataDir}/all`, texts);
        using _ = db;
        const isGone = (piece: string) => gone.some(word => word === piece);
        // An empty piece keeps the places of the others.
        const without = texts.map(text =>
            text
                .split(' ')
                .map(piece => (isGone(piece) ? '' : piece))
                .join(' ')
        );
        const expected = await open(`${dataDir}/without`, without);
        using expectedDb = expected.db;

        await words.delete(gone.map(idOf));
        await expect.poll(() => words.deletedLeft()).toBe(0);

        expect(countsOf(db)).toEqual(countsOf(expectedDb));
        expect(db.prepare('SELECT count(*) AS count FROM words').get()).toEqual(
            expectedDb.prepare('SELECT count(*) AS count FROM words').get()
        );
    });

    it('leaves plain text in the Source, and a later Source adds a new word', async ({
        dataDir
    }) => {
        const { db, words, sources, projectId, idOf } = await open(dataDir, ['朝 夜']);
        using _ = db;
        const morning = idOf('朝');

        await words.delete([morning]);
        // Before the clean-up, so that it does not take the new one.
        const { id } = await sources.create(source(projectId, '朝'));
        await expect.poll(() => words.deletedLeft()).toBe(0);

        await expect(words.get(morning)).rejects.toThrow('word.notFound');
        const [first] = await sources.list(projectId);
        await expect(sources.read(first?.id ?? '')).resolves.toMatchObject({
            lines: JSON.stringify([[['朝 夜', [2, 1, idOf('夜'), 2]]]])
        });
        await expect(words.knownIn(id)).resolves.toEqual([]);
        expect(idOf('朝')).toBeGreaterThan(morning);
    });

    it('goes on at the next start', async ({ dataDir }) => {
        const first = await open(dataDir, texts);
        await first.words.delete([first.idOf('夜')]);
        first.db.close();

        using db = await openDatabase({ dataDir, now: () => 100 });
        createStores(db, () => 100);

        await expect
            .poll(() => db.prepare('SELECT count(*) AS count FROM words WHERE deleted').get())
            .toEqual({ count: 0 });
    });

    it('tells the Sources about a Compound that is gone', async ({ dataDir }) => {
        const { db, words, idOf } = await open(dataDir, ['朝 夜']);
        using _ = db;
        db.prepare('INSERT INTO user_words (text, word_id, promoted) VALUES (?, ?, 0)').run(
            '朝 夜',
            idOf('朝')
        );

        await words.delete([idOf('朝')]);

        await expect(words.userWords()).resolves.toEqual({ texts: [], revision: 2 });
    });

    it('hides the word at once, and says how many Sources are left', async ({ dataDir }) => {
        const { db, words, projects, projectId, idOf } = await open(dataDir, texts);
        using _ = db;
        const scope = { kind: 'project', id: projectId } as const;
        const sort = { by: 'occurrences', desc: true } as const;
        const id = idOf('夜');

        const deleted = words.delete([id]);
        const listed = words.list({ scope, known: 'all', sort, offset: 0, limit: 10 });

        await expect(words.deletedLeft()).resolves.toBeGreaterThan(0);
        await expect(deleted).resolves.toBe(2);
        expect((await listed).rows.map(({ wordId }) => wordId)).not.toContain(id);
        await expect(words.get(id)).rejects.toThrow('word.notFound');
        await expect(projects.untouchedWords(projectId)).resolves.toBe(2);
    });

    it('keeps the words that a deleted Project spared for another', async ({ dataDir }) => {
        const { db, words, projects, sources, projectId, idOf } = await open(dataDir, ['朝 夜 山']);
        using _ = db;
        const other = await projects.create({ name: 'Lantern Street' });
        await sources.create(source(other.id, '夜'));
        // Its Sources are still to go, as after a quit.
        db.prepare('UPDATE projects SET deleted = 2 WHERE id = ?').run(projectId);
        db.prepare('DELETE FROM project_words WHERE project_id = ? AND word_id = ?').run(
            projectId,
            idOf('夜')
        );

        await words.delete([idOf('山')]);
        await expect.poll(() => words.deletedLeft()).toBe(0);
        await projects.delete({ id: other.id });

        await expect
            .poll(() => db.prepare('SELECT count(*) AS count FROM projects').get())
            .toEqual({ count: 0 });
        expect(idOf('夜')).toBeGreaterThan(0);
        expect(idOf('山')).toBeNaN();
    });

    it('says when the clean-up failed, and goes on with the next delete', async ({ dataDir }) => {
        const { db, words, idOf } = await open(dataDir, texts);
        using _ = db;
        db.exec(
            "CREATE TRIGGER fail BEFORE DELETE ON occurrences BEGIN SELECT raise(ABORT, 'full'); END"
        );
        await words.delete([idOf('夜')]);
        await expect(words.deletedLeft()).rejects.toThrow('full');
        db.exec('DROP TRIGGER fail');

        await words.delete([idOf('山')]);

        await expect.poll(() => words.deletedLeft()).toBe(0);
        expect(db.prepare('SELECT count(*) AS count FROM words WHERE deleted').get()).toEqual({
            count: 0
        });
    });
});
