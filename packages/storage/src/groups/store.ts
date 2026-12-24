import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';

import { MichigoError } from '@michigo/core';
import { SourceGroupSchema } from '@michigo/core/schemas';
import type { GroupStore } from '@michigo/source';

import { inTransaction } from '../transaction';

export function createGroupStore(db: DatabaseSync): GroupStore {
    const findProject = db.prepare('SELECT 1 FROM projects WHERE id = ? AND NOT deleted');
    const list = db.prepare(
        'SELECT id, name, collapsed FROM source_groups WHERE project_id = ? ORDER BY position, rowid'
    );
    const insert = db.prepare(`
        INSERT INTO source_groups (id, project_id, name, position)
        SELECT :id, :projectId, :name, ifnull(max(position) + 1, 0) FROM source_groups
        WHERE project_id = :projectId
    `);
    const rename = db.prepare('UPDATE source_groups SET name = ? WHERE id = ?');
    const collapse = db.prepare('UPDATE source_groups SET collapsed = ? WHERE id = ?');
    const others = db.prepare(`
        SELECT id FROM source_groups
        WHERE id <> :id AND project_id = (SELECT project_id FROM source_groups WHERE id = :id)
        ORDER BY position, rowid
    `);
    const place = db.prepare('UPDATE source_groups SET position = ? WHERE id = ?');
    // In their order, after the Sources that are Ungrouped already.
    const ungroup = db.prepare(`
        UPDATE source_places SET group_id = NULL, position = position + 1 + (
            SELECT ifnull(max(position), -1) FROM source_places JOIN sources ON key = source_key
            WHERE group_id IS NULL
                AND project_id = (SELECT project_id FROM source_groups WHERE id = :id)
        )
        WHERE group_id = :id
    `);
    const remove = db.prepare('DELETE FROM source_groups WHERE id = ?');

    return {
        list: async projectId =>
            list
                .all(projectId)
                .map(row => SourceGroupSchema.parse({ ...row, collapsed: row['collapsed'] === 1 })),
        async create({ projectId, name }) {
            const group = SourceGroupSchema.parse({ id: randomUUID(), name, collapsed: false });

            if (findProject.get(projectId) === undefined) {
                throw new MichigoError('project.notFound');
            }
            insert.run({ id: group.id, projectId, name });

            return group;
        },
        async rename({ id, name }) {
            rename.run(name, id);
        },
        async setCollapsed({ id, collapsed }) {
            collapse.run(Number(collapsed), id);
        },
        async move({ id, index }) {
            inTransaction(db, () => {
                const ids = others.all({ id }).map(row => String(row['id']));

                for (const [position, group] of ids.toSpliced(index, 0, id).entries()) {
                    place.run(position, group);
                }
            });
        },
        async delete(id) {
            inTransaction(db, () => {
                ungroup.run({ id });
                remove.run(id);
            });
        }
    };
}
