import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';

import { MichigoError } from '@michigo/core';
import { SourceSchema } from '@michigo/core/schemas';
import type { SourceStore } from '@michigo/source';

import { inTransaction } from '../transaction';
import { createWordFinder } from './words';

export function createSourceStore(db: DatabaseSync, now: () => number): SourceStore {
    const findProject = db.prepare('SELECT 1 FROM projects WHERE id = ? AND NOT deleted');
    const insertSource = db.prepare(`
        INSERT INTO sources
            (id, project_id, title, created_at, format, pipeline_version, file_name, content)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const list = db.prepare(`
        SELECT id, project_id AS projectId, title, format, file_name AS fileName,
            created_at AS createdAt
        FROM sources WHERE project_id = ? ORDER BY created_at, key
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

    return {
        async create({ projectId, title, input, format, pipelineVersion, lines, ...found }) {
            const source = SourceSchema.parse({
                id: randomUUID(),
                projectId,
                title,
                format,
                fileName: input.fileName,
                createdAt: now()
            });

            // The learner can delete the Project while a long text is read.
            if (findProject.get(projectId) === undefined) {
                throw new MichigoError('source.projectGone');
            }
            inTransaction(db, () => {
                const { lastInsertRowid: key } = insertSource.run(
                    source.id,
                    projectId,
                    title,
                    source.createdAt,
                    format,
                    pipelineVersion,
                    input.fileName ?? null,
                    input.content
                );

                const sentenceIds: (number | bigint)[] = [];
                for (const { start, end, sentences } of lines) {
                    const line = insertLine.run(key, start ?? null, end ?? null).lastInsertRowid;

                    for (const { offset, text } of sentences) {
                        sentenceIds.push(insertSentence.run(line, offset, text).lastInsertRowid);
                    }
                }

                const words = found.words.map(findWord);
                const { occurrences } = found;
                for (let at = 0; at < occurrences.length; at += 4) {
                    const [sentence = -1, offset = 0, length = 0, word = -1] = occurrences.subarray(
                        at,
                        at + 4
                    );
                    const id = sentenceIds[sentence];
                    const saved = words[word];

                    if (id === undefined || saved === undefined) {
                        throw new RangeError(
                            'An occurrence names a Sentence or a word that is missing'
                        );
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
            });

            return source;
        },
        list: async projectId =>
            SourceSchema.array().parse(
                list.all(projectId).map(row => ({ ...row, fileName: row['fileName'] ?? undefined }))
            )
    };
}
