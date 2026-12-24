import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';

import { MichigoError } from '@michigo/core';
import { SourceSchema } from '@michigo/core/schemas';
import type { SourceStore } from '@michigo/source';

import { inTransaction } from '../transaction';

export function createSourceStore(db: DatabaseSync, now: () => number): SourceStore {
    const findProject = db.prepare('SELECT 1 FROM projects WHERE id = ? AND NOT deleted');
    const insertSource = db.prepare(`
        INSERT INTO sources
            (id, project_id, title, created_at, format, pipeline_version, file_name, content)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertLine = db.prepare(
        'INSERT INTO lines (source_key, start_ms, end_ms) VALUES (?, ?, ?)'
    );
    const insertSentence = db.prepare(
        'INSERT INTO sentences (line_id, offset, text) VALUES (?, ?, ?)'
    );

    return {
        async create({ projectId, title, input, format, pipelineVersion, lines }) {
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

                for (const { start, end, sentences } of lines) {
                    const line = insertLine.run(key, start ?? null, end ?? null).lastInsertRowid;

                    for (const { offset, text } of sentences) {
                        insertSentence.run(line, offset, text);
                    }
                }
            });

            return source;
        }
    };
}
