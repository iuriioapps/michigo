import type { DatabaseSync } from 'node:sqlite';
import { setImmediate } from 'node:timers/promises';

import { type Logger, MichigoError } from '@michigo/core';
import { WordSchema, type WordView } from '@michigo/core/schemas';
import type { CoverageStore, WordStore } from '@michigo/vocab';

import { createSourceCounter } from '../counts/count';
import { inTransaction } from '../transaction';
import { createFilterValues, createWordExport, createWordList, createWordView } from './list';

/** How long one step takes deleted words out of Sources. */
const CLEAN_MS = 40;

export function createWordStore(
    db: DatabaseSync,
    coverage: CoverageStore,
    log?: Logger
): WordStore {
    const list = createWordList(db);
    const viewOf = createWordView(db);
    const filterValues = createFilterValues(db);
    const exportCsv = createWordExport(db);
    const coverageOf = {
        project: async (id: string) => coverage.ofProject(id),
        group: async (id: string) => coverage.ofGroup(id),
        source: async (id: string) => coverage.ofSource(id)
    };
    const countChanges = db.prepare('SELECT total_changes() AS count');
    let lastGap = { key: '', count: 0 };
    /** Counted once for the calls that a page makes together. Only this connection writes. */
    async function gapWordsOf({ scope, known }: WordView): Promise<number> {
        if (known !== 'gap') {
            return 0;
        }
        const key = `${scope.id} ${String(countChanges.get()?.['count'])}`;

        if (lastGap.key !== key) {
            lastGap = { key, count: (await coverageOf[scope.kind](scope.id)).gapWords };
        }

        return lastGap.count;
    }
    const get = db.prepare('SELECT id, known FROM words WHERE id = ? AND NOT deleted');
    const spellingsOf = db.prepare(
        'SELECT id, text, reading FROM spellings WHERE word_id = ? ORDER BY id'
    );
    const knownIn = db.prepare(`
        SELECT DISTINCT words.id FROM sources
        JOIN lines ON source_key = sources.key
        JOIN sentences ON line_id = lines.id
        JOIN occurrences ON sentence_id = sentences.id
        JOIN words ON words.id = word_id
        WHERE sources.id = ? AND known AND NOT words.deleted
    `);
    const setKnown = db.prepare('UPDATE words SET known = ? WHERE id = ?');
    const revision = db.prepare('SELECT ifnull(max(id), 0) AS id FROM user_word_changes');
    const userWords = db.prepare('SELECT text FROM user_words ORDER BY text');

    const counter = createSourceCounter(db);
    const markDeleted = db.prepare(`
        UPDATE words SET deleted = 1, lexeme = NULL, lexeme_reading = NULL
        WHERE id IN (SELECT value FROM json_each(?))
    `);
    const removeUserWords = db.prepare(
        'DELETE FROM user_words WHERE word_id IN (SELECT value FROM json_each(?))'
    );
    // A CROSS JOIN keeps this order. SQLite would start with every row of source_words.
    const DELETED = `
        FROM words CROSS JOIN source_words ON word_id = words.id
        JOIN sources ON sources.key = source_key LEFT JOIN source_places USING (source_key)
        WHERE words.deleted
    `;
    // Exact for one word, and at most this for more. An exact count reads each Source of each word.
    const countSources = db.prepare(`
        SELECT min(
            (SELECT count(*) FROM sources),
            (SELECT ifnull(sum(sources), 0) FROM project_words
                WHERE project_id IN (SELECT id FROM projects)
                    AND word_id IN (SELECT value FROM json_each(?)))
        ) AS count
    `);
    const nextDeleted = db.prepare(`
        SELECT source_key AS key, group_id AS groupId, (
            -- A deleted Project keeps its words as they are. Their own clean-up goes by them.
            SELECT id FROM projects WHERE id = project_id AND NOT projects.deleted
        ) AS projectId ${DELETED} LIMIT 1
    `);
    const removeWords = db.prepare(
        'DELETE FROM words WHERE id IN (SELECT id FROM words WHERE deleted LIMIT 500)'
    );

    /** The Sources to go, while the clean-up runs. */
    let left = 0;
    let isCleaning = false;
    let failure: unknown;

    /** Many Sources in one transaction, because they change the same pages. False when none is left. */
    const cleanSome = () =>
        inTransaction(db, () => {
            for (const end = performance.now() + CLEAN_MS; performance.now() < end; left -= 1) {
                const source = nextDeleted.get();

                if (source === undefined) {
                    return removeWords.run().changes > 0;
                }
                const { projectId, groupId } = source;

                counter.removeDeleted(Number(source['key']), {
                    projectId: typeof projectId === 'string' ? projectId : undefined,
                    groupId: typeof groupId === 'string' ? groupId : null
                });
            }

            return true;
        });

    /**
     * Takes the deleted words out of their Sources. A common word takes minutes, so other calls get their
     * turn in between. What a quit or an error leaves, the next start or the next delete takes out.
     */
    async function clean(): Promise<void> {
        if (isCleaning) {
            return;
        }
        isCleaning = true;
        failure = undefined;
        try {
            while (db.isOpen && cleanSome()) {
                await setImmediate();
            }
        } catch (error) {
            failure = error;
            log?.error('storage', 'words.clean.failed', {}, error);
        }
        isCleaning = false;
    }
    void clean();
    db.exec('DELETE FROM pieces WHERE text NOT IN (SELECT unrecognized FROM project_words)');

    return {
        async delete(ids) {
            const input = JSON.stringify(ids);

            const count = Number(countSources.get(input)?.['count']);
            inTransaction(db, () => {
                removeUserWords.run(input);
                markDeleted.run(input);
            });
            left = Math.max(0, left) + count;
            const total = left;
            void clean();

            return total;
        },
        async deletedLeft() {
            if (failure !== undefined) {
                throw failure;
            }

            return isCleaning ? Math.max(1, left) : 0;
        },
        async get(id) {
            const word = get.get(id);

            if (word === undefined) {
                throw new MichigoError('word.notFound');
            }

            return WordSchema.parse({
                ...word,
                known: word['known'] === 1,
                spellings: spellingsOf.all(id)
            });
        },
        async list(query) {
            return list(query, await gapWordsOf(query));
        },
        exportCsv: async view => exportCsv(view, await gapWordsOf(view)),
        knownIn: async sourceId => knownIn.all(sourceId).map(row => Number(row['id'])),
        filterValues: async view => filterValues(view, await gapWordsOf(view)),
        async select({ kind, view, words }) {
            const changes = { known: 'NOT known', unknown: 'known', delete: 'true' }[kind];
            const [chosen, ids] = 'ids' in words ? ['IN', words.ids] : ['NOT IN', words.except];
            const { matching, input } = viewOf(view, await gapWordsOf(view));

            return db
                .prepare(
                    `SELECT word_id AS id FROM (${matching}) WHERE word_id <> 0 AND ${changes}
                        AND word_id ${chosen} (SELECT value FROM json_each(:ids))`
                )
                .all({ ...input, ids: JSON.stringify(ids) })
                .map(row => Number(row['id']));
        },
        async setKnown({ ids, known }) {
            inTransaction(db, () => {
                for (const id of ids) {
                    setKnown.run(known ? 1 : 0, id);
                }
            });
        },
        userWords: async () => ({
            texts: userWords.all().map(row => String(row['text'])),
            revision: Number(revision.get()?.['id'])
        })
    };
}
