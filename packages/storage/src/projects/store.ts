import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { setImmediate } from 'node:timers/promises';

import { ProjectSchema } from '@michigo/core/schemas';
import type { ProjectStore } from '@michigo/source';

export function createProjectStore(db: DatabaseSync, now: () => number): ProjectStore {
    const list = db.prepare(
        'SELECT id, name, created_at AS createdAt FROM projects WHERE NOT deleted ORDER BY created_at, rowid'
    );
    const insert = db.prepare('INSERT INTO projects (id, name, created_at) VALUES (?, ?, ?)');
    const rename = db.prepare('UPDATE projects SET name = ? WHERE id = ?');
    const hide = db.prepare('UPDATE projects SET deleted = 1 WHERE id = ?');
    const removeSource = db.prepare(`
        DELETE FROM sources WHERE key =
            (SELECT key FROM sources JOIN projects ON projects.id = project_id WHERE deleted LIMIT 1)
    `);
    const remove = db.prepare('DELETE FROM projects WHERE deleted');

    /**
     * Removes the deleted Projects, one Source in each transaction. 3,000 Sources take over a minute, so
     * other calls get their turn in between. What a quit or an error leaves, the next start removes.
     */
    async function clean(): Promise<void> {
        while (db.isOpen && removeSource.run().changes > 0) {
            // oxlint-disable-next-line no-await-in-loop -- the pause is the point.
            await setImmediate();
        }
        if (db.isOpen) {
            remove.run();
        }
    }
    void clean().catch(() => undefined);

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
            hide.run(id);
            void clean().catch(() => undefined);
        }
    };
}
