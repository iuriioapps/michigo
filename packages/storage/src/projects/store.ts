import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { setImmediate } from 'node:timers/promises';

import type { Logger } from '@michigo/core';
import { ProjectSchema } from '@michigo/core/schemas';
import type { ProjectStore } from '@michigo/source';

import { inTransaction } from '../transaction';

// A word that the learner did nothing with.
// shortcut: a global Word List has to keep a word too, once it is stored (#185).
export const UNTOUCHED = `
    NOT known AND NOT added AND NOT words.deleted AND chosen_parts_of_speech IS NULL
    AND NOT EXISTS (SELECT 1 FROM user_words WHERE user_words.word_id = words.id)
    AND NOT EXISTS (SELECT 1 FROM personal_dictionary WHERE personal_dictionary.word_id = words.id)
`;
const UNTOUCHED_IN_PROJECT = `
    FROM project_words JOIN words ON words.id = word_id WHERE ${UNTOUCHED}
`;

export function createProjectStore(
    db: DatabaseSync,
    now: () => number,
    log?: Logger
): ProjectStore {
    const list = db.prepare(
        'SELECT id, name, created_at AS createdAt FROM projects WHERE NOT deleted ORDER BY created_at, rowid'
    );
    const insert = db.prepare('INSERT INTO projects (id, name, created_at) VALUES (?, ?, ?)');
    const rename = db.prepare('UPDATE projects SET name = ? WHERE id = ?');
    // A second delete does not take back the words of the first.
    const hide = db.prepare('UPDATE projects SET deleted = max(deleted, ?) WHERE id = ?');
    // The words of a Project that goes without them must stay, also those of a Project whose words are
    // still to go. Without this, they would occur nowhere once the Sources of both are gone.
    const spareWords = db.prepare(`
        DELETE FROM project_words
        WHERE project_id IN (SELECT id FROM projects WHERE deleted = 2) AND word_id IN (
            SELECT word_id FROM project_words
            WHERE project_id = (SELECT id FROM projects WHERE id = ? AND NOT deleted)
        )
    `);
    const removeSource = db.prepare(`
        DELETE FROM sources WHERE key =
            (SELECT key FROM sources JOIN projects ON projects.id = project_id WHERE deleted LIMIT 1)
    `);
    // Only after `removeSource` finds nothing more, so each Source that is left counts.
    const removeWords = db.prepare(`
        DELETE FROM words WHERE id IN (
            SELECT words.id ${UNTOUCHED_IN_PROJECT}
                AND project_id IN (SELECT id FROM projects WHERE deleted = 2)
                AND NOT EXISTS (SELECT 1 FROM source_words WHERE source_words.word_id = words.id)
            LIMIT 500
        )
    `);
    // Not as a lookup for each word: SQLite then reads the words of every Project each time.
    const countUntouched = db.prepare(`
        SELECT count(*) AS count ${UNTOUCHED_IN_PROJECT} AND project_id = :id AND words.id NOT IN (
            SELECT word_id FROM project_words
            WHERE project_id IN (SELECT id FROM projects WHERE id <> :id AND NOT deleted)
        )
    `);
    const remove = db.prepare('DELETE FROM projects WHERE deleted');

    /**
     * Removes the deleted Projects, one Source in each transaction. 3,000 Sources take minutes, so
     * other calls get their turn in between. What a quit or an error leaves, the next start removes.
     */
    async function clean(): Promise<void> {
        try {
            while (db.isOpen && (removeSource.run().changes > 0 || removeWords.run().changes > 0)) {
                await setImmediate();
            }
            if (db.isOpen) {
                remove.run();
            }
        } catch (error) {
            log?.error('storage', 'projects.clean.failed', {}, error);
        }
    }
    void clean();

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
        async delete({ id, untouchedWords }) {
            inTransaction(db, () => {
                if (untouchedWords !== true) {
                    spareWords.run(id);
                }
                hide.run(untouchedWords === true ? 2 : 1, id);
            });
            void clean();
        },
        untouchedWords: async id => Number(countUntouched.get({ id })?.['count'])
    };
}
