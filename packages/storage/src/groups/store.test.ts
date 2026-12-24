import type { DatabaseSync } from 'node:sqlite';

import type { NewSource, SourceWord } from '@michigo/source';
import { describe, expect, it as base } from 'vitest';

import { migrations } from '../migrations';
import { openDatabase } from '../open';
import { createStores } from '../stores';
import { dataDir as dataDirFixture } from '../test/fixtures';

const it = base.extend('dataDir', dataDirFixture);

/** A Source with one Sentence, in which `ア*` is an Unrecognized piece and any other text a word. */
const source = (projectId: string, text: string): NewSource => {
    const pieces = text.split(' ');
    const texts = [...new Set(pieces)];

    return {
        projectId,
        title: text,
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

/** A Project with the groups 春 and 夏, and a Source for each text. */
const open = async (dataDir: string, ...texts: string[]) => {
    const db = await openDatabase({ dataDir, now: () => 100 });
    const stores = createStores(db, () => 100);
    const { id } = await stores.projects.create({ name: 'Starfall' });
    const spring = await stores.groups.create({ projectId: id, name: '春' });
    const summer = await stores.groups.create({ projectId: id, name: '夏' });
    const ids: string[] = [];
    for (const text of texts) {
        ids.push((await stores.sources.create(source(id, text))).id);
    }
    /** The titles of a group, or of Ungrouped, in their order. */
    const titles = async (groupId?: string, projectId = id) =>
        (await stores.sources.list(projectId))
            .filter(one => one.groupId === groupId)
            .map(({ title }) => title);

    return { db, id, ids, spring: spring.id, summer: summer.id, titles, ...stores };
};

/** The kept counts of each owner next to what its Sources hold. */
function countsOf(db: DatabaseSync, owner: 'project' | 'group') {
    const kept = `
        SELECT ${owner}_id AS owner, word_id, unrecognized, count, round(share, 9) AS share, sources
        FROM ${owner}_words ORDER BY 1, 2, 3
    `;
    const counted = `
        SELECT owner, ifnull(word_id, 0) AS word_id, ifnull(occurrences.unrecognized, '') AS unrecognized,
            count(*) AS count, round(sum(1.0 / total), 9) AS share,
            count(DISTINCT key) AS sources
        FROM (SELECT ${owner}_id AS owner, key FROM sources JOIN source_places ON source_key = key)
        JOIN source_counts ON source_counts.source_key = key JOIN lines ON lines.source_key = key
        JOIN sentences ON line_id = lines.id JOIN occurrences ON sentence_id = sentences.id
        WHERE owner IS NOT NULL GROUP BY 1, 2, 3 ORDER BY 1, 2, 3
    `;

    return { kept: db.prepare(kept).all(), counted: db.prepare(counted).all() };
}

const lexemes = (db: DatabaseSync) =>
    db
        .prepare('SELECT lexeme FROM words ORDER BY id')
        .all()
        .map(row => row['lexeme']);

describe('createGroupStore', () => {
    it('keeps the groups of a Project in the order of the learner', async ({ dataDir }) => {
        const { db, id, spring, summer, groups, projects } = await open(dataDir);
        using _ = db;
        const other = await projects.create({ name: 'Moonrise' });
        await groups.create({ projectId: other.id, name: '海' });
        const autumn = await groups.create({ projectId: id, name: '秋' });

        await groups.move({ id: autumn.id, index: 0 });
        await groups.rename({ id: spring, name: '冬' });
        await groups.setCollapsed({ id: summer, collapsed: true });

        await expect(groups.list(id)).resolves.toEqual([
            { id: autumn.id, name: '秋', collapsed: false },
            { id: spring, name: '冬', collapsed: false },
            { id: summer, name: '夏', collapsed: true }
        ]);
        await expect(groups.list(other.id)).resolves.toMatchObject([{ name: '海' }]);
    });

    it('moves the Sources of a deleted group to the end of Ungrouped', async ({ dataDir }) => {
        const { db, id, ids, spring, titles, groups, sources } = await open(
            dataDir,
            '朝',
            '昼',
            '夜'
        );
        using _ = db;
        const [morning = '', noon = ''] = ids;
        await sources.move({ id: morning, groupId: spring, index: 0 });
        await sources.move({ id: noon, groupId: spring, index: 0 });

        await groups.delete(spring);

        await expect(titles()).resolves.toEqual(['夜', '昼', '朝']);
        await expect(groups.list(id)).resolves.toHaveLength(1);
        expect(db.prepare('SELECT count(*) AS rows FROM group_words').get()).toEqual({ rows: 0 });
    });

    it('changes nothing for a group that is gone, and goes with its Project', async ({
        dataDir
    }) => {
        const { db, id, spring, groups, projects } = await open(dataDir);
        using _ = db;
        await groups.delete(spring);

        await groups.rename({ id: spring, name: '冬' });
        await groups.setCollapsed({ id: spring, collapsed: true });
        await groups.move({ id: spring, index: 0 });
        await groups.delete(spring);

        await expect(groups.list(id)).resolves.toMatchObject([{ name: '夏' }]);
        await projects.delete({ id });
        await expect(groups.create({ projectId: id, name: '冬' })).rejects.toThrow(
            'project.notFound'
        );
        await expect
            .poll(() => db.prepare('SELECT count(*) AS rows FROM source_groups').get())
            .toEqual({ rows: 0 });
    });
});

describe('the place of a Source', () => {
    it('changes inside a group and between groups', async ({ dataDir }) => {
        const { db, ids, spring, summer, titles, sources } = await open(dataDir, '朝', '昼', '夜');
        using _ = db;
        const [morning = '', noon = '', night = ''] = ids;

        await sources.move({ id: night, groupId: null, index: 0 });
        await expect(titles()).resolves.toEqual(['夜', '朝', '昼']);
        await sources.move({ id: morning, groupId: spring, index: 0 });
        await sources.move({ id: noon, groupId: spring, index: 0 });
        await expect(titles(spring)).resolves.toEqual(['昼', '朝']);
        await sources.move({ id: morning, groupId: summer, index: 5 });
        await sources.move({ id: noon, groupId: null, index: 1 });

        await expect(titles()).resolves.toEqual(['夜', '昼']);
        await expect(titles(spring)).resolves.toEqual([]);
        await expect(titles(summer)).resolves.toEqual(['朝']);
    });

    it('can only be in a group of its Project', async ({ dataDir }) => {
        const { db, id, ids, groups, projects, sources, titles } = await open(dataDir, '朝');
        using _ = db;
        const other = await projects.create({ name: 'Moonrise' });
        const sea = await groups.create({ projectId: other.id, name: '海' });

        await expect(sources.move({ id: ids[0] ?? '', groupId: sea.id, index: 0 })).rejects.toThrow(
            'source.groupGone'
        );
        await expect(sources.move({ id, groupId: null, index: 0 })).rejects.toThrow(
            'source.notFound'
        );
        await expect(titles()).resolves.toEqual(['朝']);
    });

    it('can be a group from the start', async ({ dataDir }) => {
        const { db, id, spring, groups, sources, titles } = await open(dataDir);
        using _ = db;

        const morning = await sources.create({ ...source(id, '朝'), groupId: spring });
        await sources.create({ ...source(id, '昼'), groupId: spring });

        expect(morning.groupId).toBe(spring);
        await expect(titles(spring)).resolves.toEqual(['朝', '昼']);
        await expect(sources.read(morning.id)).resolves.toMatchObject({ source: morning });
        const { kept, counted } = countsOf(db, 'group');
        expect(kept).toHaveLength(2);
        expect(kept).toEqual(counted);
        await groups.delete(spring);
        await expect(sources.create({ ...source(id, '夜'), groupId: spring })).rejects.toThrow(
            'source.groupGone'
        );
        await expect(titles()).resolves.toEqual(['朝', '昼']);
    });

    it('can be in another Project', async ({ dataDir }) => {
        const { db, id, ids, spring, projects, sources, titles } = await open(dataDir, '朝 夜');
        using _ = db;
        const other = await projects.create({ name: 'Moonrise' });
        await sources.create(source(other.id, '海'));
        const [moved = ''] = ids;
        await sources.move({ id: moved, groupId: spring, index: 0 });

        await sources.moveToProject({ id: moved, projectId: other.id });

        await expect(sources.list(id)).resolves.toEqual([]);
        await expect(titles(undefined, other.id)).resolves.toEqual(['海', '朝 夜']);
        // To where it is, which must not lose its group.
        const sea = await sources.moveToProject({ id: moved, projectId: other.id });
        expect(sea).toBeUndefined();
        await projects.delete({ id });
        await expect(sources.moveToProject({ id: moved, projectId: id })).rejects.toThrow(
            'source.projectGone'
        );
    });
});

describe('the counts', () => {
    it('follow each Source that moves or goes', async ({ dataDir }) => {
        const { db, id, ids, spring, summer, coverage, groups, projects, sources, words } =
            await open(dataDir, '朝 朝 夜 ア1', '朝 海 ア1 ア1', '山', '夜 夜 山');
        using _ = db;
        const [one = '', two = '', three = '', four = ''] = ids;
        const other = await projects.create({ name: 'Moonrise' });
        const check = () => {
            for (const owner of ['project', 'group'] as const) {
                const { kept, counted } = countsOf(db, owner);

                expect(kept).toEqual(counted);
            }
        };

        for (const step of [
            () => sources.move({ id: one, groupId: spring, index: 0 }),
            () => sources.move({ id: two, groupId: spring, index: 0 }),
            () => sources.move({ id: two, groupId: spring, index: 1 }),
            () => sources.move({ id: three, groupId: summer, index: 0 }),
            () => sources.move({ id: one, groupId: summer, index: 1 }),
            () => sources.moveToProject({ id: two, projectId: other.id }),
            () => sources.delete({ id: four }),
            () => sources.create(source(id, '海 ア2')),
            () => words.setKnown({ ids: [1], known: true })
        ]) {
            await step();
            check();
        }

        const counts = new Map(
            (await coverage.inProject(id)).map(count => [count.id, count] as const)
        );
        // 朝 朝 夜 ア1 and 山, of which 朝 is Known.
        expect(counts.get(summer)).toMatchObject({
            percent: 40,
            words: 4,
            knownWords: 1,
            unrecognized: 1,
            gapWords: 3
        });
        expect(counts.get(spring)).toMatchObject({ percent: 0, words: 0, gapWords: 0 });
        expect(counts.size).toBe(5);
        await coverage.setOptions({ projectId: id, counting: 'average' });
        // The average of 50% and 0%.
        expect((await coverage.inProject(id)).find(count => count.id === summer)?.percent).toBe(25);
        await groups.delete(summer);
        check();
    });
});

describe('deleting a Source', () => {
    it('keeps its words, and takes the untouched ones that occur only in it when told', async ({
        dataDir
    }) => {
        const { db, id, ids, spring, projects, sources, words } = await open(
            dataDir,
            '朝 夜 海 ア1',
            '山',
            '空'
        );
        using _ = db;
        const [first = '', second = '', third = ''] = ids;
        const other = await projects.create({ name: 'Moonrise' });
        await sources.create(source(other.id, '夜'));
        await words.setKnown({ ids: [3], known: true });
        await sources.move({ id: first, groupId: spring, index: 0 });

        // 夜 is in the other Project and 海 is Known.
        await expect(sources.untouchedWords(first)).resolves.toBe(1);
        await sources.delete({ id: first, untouchedWords: true });
        await sources.delete({ id: second });

        expect(lexemes(db)).toEqual(['夜', '海', '山', '空']);
        await expect(sources.list(id)).resolves.toMatchObject([{ id: third }]);
        await sources.delete({ id: first, untouchedWords: true });
        await expect(sources.untouchedWords(first)).rejects.toThrow('source.notFound');
        expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
    });

    it('keeps its words while a Project that shares them goes with its own', async ({
        dataDir
    }) => {
        using db = await openDatabase({ dataDir, now: () => 100 });
        const { projects, sources } = createStores(db, () => 100);
        const kept = await projects.create({ name: 'Starfall' });
        const gone = await projects.create({ name: 'Lyrics' });
        const { id } = await sources.create(source(kept.id, '朝 昼'));
        await sources.create(source(gone.id, '朝 夜'));
        await sources.create(source(gone.id, '夜'));

        // The clean-up of the Project is not done yet when the Source goes.
        await projects.delete({ id: gone.id, untouchedWords: true });
        await sources.delete({ id });

        await expect
            .poll(() => db.prepare('SELECT count(*) AS n FROM projects').get()?.['n'])
            .toBe(1);
        const words = db.prepare('SELECT lexeme FROM words ORDER BY id').all();
        expect(words.map(({ lexeme }) => lexeme)).toEqual(['朝', '昼']);
    });

    it('can give a Source a new title', async ({ dataDir }) => {
        const { db, ids, sources, titles } = await open(dataDir, '朝');
        using _ = db;

        await sources.rename({ id: ids[0] ?? '', title: '夜' });

        await expect(titles()).resolves.toEqual(['夜']);
    });
});

it('gives each Source of an older database its place', async ({ dataDir }) => {
    const older = await openDatabase({
        dataDir,
        now: () => 100,
        migrations: migrations.slice(0, 5)
    });
    older.exec(`
        INSERT INTO projects (id, name, created_at) VALUES ('p', 'Starfall', 0);
        INSERT INTO sources (id, project_id, title, created_at, format, pipeline_version, content)
        VALUES ('a', 'p', 'a', 2, 'text', 1, ''), ('b', 'p', 'b', 1, 'text', 1, '')
    `);
    older.close();

    using db = await openDatabase({
        dataDir,
        now: () => 100,
        migrations: migrations.slice(0, 6)
    });

    const places = db
        .prepare(
            'SELECT id, group_id FROM sources JOIN source_places ON source_key = key ORDER BY position'
        )
        .all();
    expect(places).toEqual([
        { id: 'a', group_id: null },
        { id: 'b', group_id: null }
    ]);
});
