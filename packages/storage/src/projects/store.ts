import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';

import { ProjectSchema } from '@michigo/core/schemas';
import type { ProjectStore } from '@michigo/source';

export function createProjectStore(db: DatabaseSync, now: () => number): ProjectStore {
    const list = db.prepare(
        'SELECT id, name, created_at AS createdAt FROM projects ORDER BY created_at, rowid'
    );
    const insert = db.prepare('INSERT INTO projects (id, name, created_at) VALUES (?, ?, ?)');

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
        }
    };
}
