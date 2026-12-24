import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';

import { ProjectSchema } from '@michigo/core/schemas';
import type { ProjectStore } from '@michigo/source';

export function createProjectStore(db: DatabaseSync, now: () => number): ProjectStore {
    const list = db.prepare(
        'SELECT id, name, created_at AS createdAt FROM projects ORDER BY created_at, rowid'
    );
    const insert = db.prepare('INSERT INTO projects (id, name, created_at) VALUES (?, ?, ?)');
    const rename = db.prepare('UPDATE projects SET name = ? WHERE id = ?');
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
            // One statement is one transaction. A table that belongs to a Project deletes with it by cascade.
            remove.run(id);
        }
    };
}
