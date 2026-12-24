import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { setImmediate } from 'node:timers/promises';

import { ProjectSchema } from '@michigo/core/schemas';
import type { ProjectStore } from '@michigo/source';

export function createProjectStore(db: DatabaseSync, now: () => number): ProjectStore {
    const list = db.prepare(
        'SELECT id, name, created_at AS createdAt FROM projects ORDER BY created_at, rowid'
    );
    const insert = db.prepare('INSERT INTO projects (id, name, created_at) VALUES (?, ?, ?)');
    const rename = db.prepare('UPDATE projects SET name = ? WHERE id = ?');
    const sourcesOf = db.prepare('SELECT key FROM sources WHERE project_id = ?');
    const removeSource = db.prepare('DELETE FROM sources WHERE key = ?');
    const remove = db.prepare('DELETE FROM projects WHERE id = ?');

    return {
        list: async () => ProjectSchema.array().parse(list.all()),
        async create(input) {
            const project = ProjectSchema.parse({
                id: randomUUID(),
                name: input.name,
                createdAt: now()
            });

            insert.run(project.id, project.name, project.createdAt);

            return project;
        },
        async rename({ id, name }) {
            rename.run(name, id);
        },
        async delete(id) {
            // One statement is one transaction, and its cascade takes what belongs to the row. Deleting
            // 3,000 Sources takes over a minute, so other calls get their turn between two of them.
            for (const row of sourcesOf.all(id)) {
                removeSource.run(Number(row['key']));
                await setImmediate();
            }
            remove.run(id);
        }
    };
}
