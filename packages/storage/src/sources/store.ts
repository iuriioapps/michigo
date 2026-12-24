import { createHash, randomUUID } from 'node:crypto';
import type { DatabaseSync, SQLOutputValue } from 'node:sqlite';

import { MichigoError } from '@michigo/core';
import { type Source, SourceSchema } from '@michigo/core/schemas';
import type { SourceReading, SourceStore } from '@michigo/source';

import { type SourceOwners, createSourceCounter } from '../counts/count';
import { UNTOUCHED } from '../projects/store';
import { inTransaction } from '../transaction';
import { createWordFinder } from './words';

export function createSourceStore(db: DatabaseSync, now: () => number): SourceStore {
    const findProject = db.prepare('SELECT 1 FROM projects WHERE id = ? AND NOT deleted');
    const insertSource = db.prepare(`
        INSERT INTO sources
            (id, project_id, title, created_at, format, pipeline_version, file_name, content)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const columns = `id, project_id AS projectId, group_id AS groupId, title, format,
        file_name AS fileName, created_at AS createdAt`;
    const list = db.prepare(`
        SELECT ${columns} FROM sources JOIN source_places ON source_key = key
        WHERE project_id = ? ORDER BY position, key
    `);
    const find = db.prepare(`
        SELECT key, ${columns} FROM sources JOIN source_places ON source_key = key
        WHERE id = ? AND project_id IN (SELECT id FROM projects WHERE NOT deleted)
    `);
    const sentencesOf = db.prepare(`
        SELECT line_id AS line, s.offset, text, (
            SELECT group_concat(
                offset || ',' || length || ',' || ifnull(word_id, 0) || ',' || ifnull(spelling_id, 0)
                ORDER BY offset
            )
            FROM occurrences WHERE sentence_id = s.id
        ) AS words
        FROM lines JOIN sentences s ON s.line_id = lines.id
        WHERE source_key = ? ORDER BY s.id
    `);
    const insertLine = db.prepare(
        'INSERT INTO lines (source_key, start_ms, end_ms) VALUES (?, ?, ?)'
    );
    const insertSentence = db.prepare(
        'INSERT INTO sentences (line_id, offset, text) VALUES (?, ?, ?)'
    );
    const insertOccurrence = db.prepare(`
        INSERT INTO occurrences
            (sentence_id, offset, length, word_id, spelling_id, unrecognized, joined)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const findWord = createWordFinder(db, now);
    const counter = createSourceCounter(db);
    // `IS`, because Ungrouped is NULL. The Sources of a group are all in one Project.
    const append = db.prepare(`
        INSERT INTO source_places (source_key, group_id, position)
        SELECT :key, :groupId, ifnull(max(position) + 1, 0)
        FROM sources JOIN source_places ON source_key = key
        WHERE project_id = :projectId AND group_id IS :groupId
        ON CONFLICT DO UPDATE SET group_id = excluded.group_id, position = excluded.position
    `);
    const others = db.prepare(`
        SELECT key FROM sources JOIN source_places ON source_key = key
        WHERE project_id = :projectId AND group_id IS :groupId AND key <> :key
        ORDER BY position, key
    `);
    const place = db.prepare(
        'UPDATE source_places SET group_id = ?, position = ? WHERE source_key = ?'
    );
    const groupIn = db.prepare('SELECT 1 FROM source_groups WHERE id = ? AND project_id = ?');
    // The type and the length stand before the content, so SQLite reads only the contents that can match.
    const contents = db.prepare(`
        SELECT content FROM sources WHERE project_id = ? AND typeof(content) = 'blob'
            AND length(content) IN (SELECT value FROM json_each(?))
    `);
    const setUserWords = db.prepare('UPDATE source_places SET user_words = ? WHERE source_key = ?');
    // One of the two is given.
    const outdated = db.prepare(`
        SELECT id FROM sources JOIN source_places ON source_key = key
        WHERE (project_id = :projectId OR id = :id) AND (
            pipeline_version < :pipelineVersion OR EXISTS (
                SELECT 1 FROM user_word_changes AS change
                JOIN lines ON lines.source_key = key
                JOIN sentences ON line_id = lines.id
                WHERE change.id > user_words AND instr(sentences.text, change.text)
            )
        ) ORDER BY key
    `);
    // So each change is searched for once, and not again at every visit.
    const upToDate = db.prepare(`
        UPDATE source_places SET user_words = (SELECT max(id) FROM user_word_changes)
        WHERE user_words < (SELECT max(id) FROM user_word_changes) AND source_key IN (
            SELECT key FROM sources WHERE (project_id = :projectId OR id = :id)
                AND pipeline_version >= :pipelineVersion
                AND id NOT IN (SELECT value FROM json_each(:outdated))
        )
    `);
    const inputOf = db.prepare('SELECT content, file_name FROM sources WHERE id = ?');
    const removeLines = db.prepare('DELETE FROM lines WHERE source_key = ?');
    const setReading = db.prepare(
        'UPDATE sources SET format = ?, pipeline_version = ? WHERE key = ?'
    );
    const rename = db.prepare('UPDATE sources SET title = ? WHERE id = ?');
    const setProject = db.prepare('UPDATE sources SET project_id = ? WHERE key = ?');
    const remove = db.prepare('DELETE FROM sources WHERE key = ?');
    // The words of the Source through its Lines, because `source_words` finds them only by the word.
    const ONLY_HERE = `
        FROM words WHERE ${UNTOUCHED} AND id IN (
            SELECT word_id FROM lines
            JOIN sentences ON line_id = lines.id
            JOIN occurrences ON sentence_id = sentences.id
            WHERE source_key = :key
        ) AND NOT EXISTS (SELECT 1 FROM source_words WHERE word_id = words.id AND source_key <> :key)
    `;
    const countOnlyHere = db.prepare(`SELECT count(*) AS count ${ONLY_HERE}`);
    const listOnlyHere = db.prepare(`SELECT id ${ONLY_HERE}`);
    // The clean-up of a Project that takes its words along must not find these occurring nowhere.
    const spareWords = db.prepare(`
        DELETE FROM project_words
        WHERE project_id IN (SELECT id FROM projects WHERE deleted = 2) AND word_id IN (
            SELECT word_id FROM lines
            JOIN sentences ON line_id = lines.id
            JOIN occurrences ON sentence_id = sentences.id
            WHERE source_key = :key
        )
    `);
    const removeWord = db.prepare('DELETE FROM words WHERE id = ?');

    const checkGroup = (groupId: string | null, projectId: string) => {
        if (groupId !== null && groupIn.get(groupId, projectId) === undefined) {
            throw new MichigoError('source.groupGone');
        }
    };
    const found = (id: string) => {
        const row = find.get(id);

        if (row === undefined) {
            throw new MichigoError('source.notFound');
        }

        return row;
    };

    /** The Lines, the Sentences and the words. */
    const saveText = (
        key: number | bigint,
        { lines, words: texts, occurrences }: SourceReading
    ) => {
        const sentenceIds: (number | bigint)[] = [];
        for (const { start, end, sentences } of lines) {
            const line = insertLine.run(key, start ?? null, end ?? null).lastInsertRowid;

            for (const { offset, text } of sentences) {
                sentenceIds.push(insertSentence.run(line, offset, text).lastInsertRowid);
            }
        }

        const words = texts.map(findWord);
        for (let at = 0; at < occurrences.length; at += 4) {
            const [sentence = -1, offset = 0, length = 0, word = -1] = occurrences.subarray(
                at,
                at + 4
            );
            const id = sentenceIds[sentence];
            const saved = words[word];

            if (id === undefined || saved === undefined) {
                throw new RangeError('An occurrence names a Sentence or a word that is missing');
            }
            insertOccurrence.run(
                id,
                offset,
                length,
                saved.wordId,
                saved.spellingId,
                saved.unrecognized,
                saved.joined
            );
        }
    };

    return {
        async create({ projectId, groupId, title, input, ...reading }) {
            const source = SourceSchema.parse({
                id: randomUUID(),
                projectId,
                groupId,
                title,
                format: reading.format,
                fileName: input.fileName,
                createdAt: now()
            });

            // The learner can delete the Project or the group while a long text is read.
            if (findProject.get(projectId) === undefined) {
                throw new MichigoError('source.projectGone');
            }
            checkGroup(groupId ?? null, projectId);
            inTransaction(db, () => {
                const { lastInsertRowid: key } = insertSource.run(
                    source.id,
                    projectId,
                    title,
                    source.createdAt,
                    reading.format,
                    reading.pipelineVersion,
                    input.fileName ?? null,
                    input.content
                );

                saveText(key, reading);
                append.run({ key, projectId, groupId: groupId ?? null });
                setUserWords.run(reading.userWordsRevision, key);
                counter.count(key, { projectId, groupId: groupId ?? null });
            });

            return source;
        },
        list: async projectId => list.all(projectId).map(sourceOf),
        async read(id) {
            const row = found(id);

            return { source: sourceOf(row), lines: linesOf(sentencesOf.all(Number(row['key']))) };
        },
        async imported({ projectId, files }) {
            const wanted = new Set(files.map(({ hash }) => hash));
            const imported = new Set<string>();
            const sizes = JSON.stringify([...new Set(files.map(({ size }) => size))]);

            // One at a time, because all contents of a Project can be large.
            for (const { content } of contents.iterate(projectId, sizes)) {
                if (content instanceof Uint8Array) {
                    const hash = createHash('sha256').update(content).digest('hex');

                    if (wanted.has(hash)) {
                        imported.add(hash);
                    }
                }
            }

            return [...imported];
        },
        async outdated({ pipelineVersion, ...of }) {
            const input = { projectId: null, id: null, ...of, pipelineVersion };

            return inTransaction(db, () => {
                const ids = outdated.all(input).map(row => String(row['id']));
                upToDate.run({ ...input, outdated: JSON.stringify(ids) });

                return ids;
            });
        },
        async input(id) {
            const row = inputOf.get(id);
            const content = row?.['content'];

            if (typeof content !== 'string' && !(content instanceof Uint8Array)) {
                throw new MichigoError('source.notFound');
            }
            const fileName = row?.['file_name'];

            return { content, fileName: typeof fileName === 'string' ? fileName : undefined };
        },
        async readAgain({ id, reading }) {
            inTransaction(db, () => {
                const row = find.get(id);

                // The learner can delete it while it is read.
                if (row === undefined) {
                    return;
                }
                const { key, ...owners } = placeOf(row);

                counter.subtract(key, owners);
                counter.forget(key);
                removeLines.run(key);
                saveText(key, reading);
                setReading.run(reading.format, reading.pipelineVersion, key);
                setUserWords.run(reading.userWordsRevision, key);
                counter.count(key, owners);
            });
        },
        async rename({ id, title }) {
            rename.run(title, id);
        },
        async move({ id, groupId, index }) {
            inTransaction(db, () => {
                const { key, projectId, groupId: from } = placeOf(found(id));

                checkGroup(groupId, projectId);
                if (groupId !== from) {
                    counter.subtract(key, { groupId: from });
                    counter.add(key, { groupId });
                }
                const keys = others
                    .all({ key, projectId, groupId })
                    .map(row => Number(row['key']))
                    .toSpliced(index, 0, key);

                for (const [position, source] of keys.entries()) {
                    place.run(groupId, position, source);
                }
            });
        },
        async moveToProject({ id, projectId }) {
            inTransaction(db, () => {
                const { key, ...from } = placeOf(found(id));

                if (findProject.get(projectId) === undefined) {
                    throw new MichigoError('source.projectGone');
                }
                if (projectId === from.projectId) {
                    return;
                }
                counter.subtract(key, from);
                setProject.run(projectId, key);
                append.run({ key, projectId, groupId: null });
                counter.add(key, { projectId });
            });
        },
        async delete({ id, untouchedWords }) {
            const row = find.get(id);

            if (row === undefined) {
                return;
            }
            const { key, ...owners } = placeOf(row);

            inTransaction(db, () => {
                const words = untouchedWords === true ? listOnlyHere.all({ key }) : [];

                if (untouchedWords !== true) {
                    spareWords.run({ key });
                }

                counter.subtract(key, owners);
                remove.run(key);
                for (const { id: word = null } of words) {
                    removeWord.run(word);
                }
            });
        },
        async untouchedWords(id) {
            return Number(countOnlyHere.get({ key: placeOf(found(id)).key })?.['count']);
        }
    };
}

type Row = Record<string, SQLOutputValue>;

const sourceOf = (row: Row): Source =>
    SourceSchema.parse({
        ...row,
        groupId: row['groupId'] ?? undefined,
        fileName: row['fileName'] ?? undefined
    });

const placeOf = ({ key, projectId, groupId }: Row): SourceOwners & { key: number } => ({
    key: Number(key),
    projectId: String(projectId),
    groupId: typeof groupId === 'string' ? groupId : null
});

/** With its line break, which is what stands between two Sentences that do not touch. */
const textOf = (row: Row, next: Row | undefined) => {
    const text = String(row['text']);

    return next !== undefined && Number(next['offset']) > Number(row['offset']) + text.length
        ? `${text}\n`
        : text;
};

/** The JSON of `SourceLine[]`, from the Sentences in their order. */
function linesOf(sentences: readonly Row[]): string {
    const lines = Map.groupBy(sentences, row => row['line']);

    return `[${Array.from(
        lines.values(),
        line =>
            `[${line
                .map(
                    (row, at) =>
                        `[${JSON.stringify(textOf(row, line[at + 1]))},[${String(row['words'] ?? '')}]]`
                )
                .join()}]`
    ).join()}]`;
}
