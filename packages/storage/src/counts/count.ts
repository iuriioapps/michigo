import type { DatabaseSync } from 'node:sqlite';

// Each occurrence of one Source, with its place in the reading order. A Sentence is shorter than the factor.
const OCCURRENCES = `
    SELECT word_id, spelling_id, unrecognized, sentence_id * 1000000 + occurrences.offset AS place
    FROM lines
    JOIN sentences ON line_id = lines.id
    JOIN occurrences ON sentence_id = sentences.id
    WHERE source_key = :key
`;

type Key = number | bigint;

/** The Project and the group whose words a Source counts in. */
export interface SourceOwners {
    readonly projectId: string;
    readonly groupId: string | null;
}

export interface SourceCounter {
    /** Counts a Source that was just saved, for itself and its owners. */
    count(key: Key, owners: SourceOwners): void;
    add(key: Key, owners: Partial<SourceOwners>): void;
    /** Counts a Source again after `change` gave it other occurrences. */
    recount(key: Key, owners: SourceOwners, change: () => void): void;
    /**
     * Takes the deleted words out of a Source, as if they were never there. Not a `recount`, which also
     * writes each word again that stays, and takes five times as long.
     */
    removeDeleted(key: Key, owners: Partial<SourceOwners>): void;
    /** Takes the words of a Source away, before its Lines or its owners change. */
    subtract(key: Key, owners: Partial<SourceOwners>): void;
}

/** Keeps the counts. Each call belongs in the transaction that changes the Source. */
export function createSourceCounter(db: DatabaseSync): SourceCounter {
    const countSource = db.prepare(`
        INSERT INTO source_counts (source_key, total, known, words, known_words, unrecognized)
        SELECT :key, count(*), ifnull(sum(known), 0),
            count(DISTINCT ifnull(word_id, unrecognized)), count(DISTINCT iif(known, word_id, NULL)),
            count(DISTINCT unrecognized)
        FROM (${OCCURRENCES}) LEFT JOIN words ON words.id = word_id
    `);
    const countUnknown = db.prepare(`
        INSERT INTO source_unknown (source_key, count, words)
        SELECT :key, count, count(*) FROM (
            SELECT count(*) AS count, max(known) AS known
            FROM (${OCCURRENCES}) LEFT JOIN words ON words.id = word_id
            GROUP BY word_id, unrecognized
        ) WHERE known IS NOT 1 GROUP BY count
    `);
    const countWords = db.prepare(`
        INSERT INTO source_words (word_id, source_key, count)
        SELECT word_id, :key, count(*) FROM (${OCCURRENCES}) WHERE word_id IS NOT NULL GROUP BY word_id
    `);
    const countSpellings = (sign: '+' | '-') =>
        db.prepare(`
            UPDATE spellings SET count = spellings.count ${sign} own.count
            FROM (SELECT spelling_id, count(*) AS count FROM (${OCCURRENCES}) GROUP BY 1) AS own
            WHERE id = spelling_id
        `);
    const addSpellings = countSpellings('+');
    const project = ownerCounts(db, 'project_words', 'project_id');
    const group = ownerCounts(db, 'group_words', 'group_id');
    const own = [
        'DELETE FROM source_counts WHERE source_key = :key',
        'DELETE FROM source_unknown WHERE source_key = :key',
        // Through the Lines, because this table finds a row only by its word.
        `DELETE FROM source_words WHERE source_key = :key AND word_id IN (
            SELECT word_id FROM (${OCCURRENCES})
        )`
    ]
        .map(sql => db.prepare(sql))
        .concat(countSpellings('-'));
    const deleted = [
        ...own.slice(0, 2),
        `DELETE FROM source_words WHERE source_key = :key
            AND word_id IN (SELECT id FROM words WHERE deleted)`,
        `DELETE FROM occurrences WHERE word_id IN (SELECT id FROM words WHERE deleted)
            AND sentence_id IN (
                SELECT sentences.id FROM sentences JOIN lines ON lines.id = line_id
                WHERE source_key = :key
            )`
    ].map(sql => (typeof sql === 'string' ? db.prepare(sql) : sql));
    const add: SourceCounter['add'] = (key, { projectId, groupId }) => {
        project.add(key, projectId);
        group.add(key, groupId);
    };
    const count: SourceCounter['count'] = (key, owners) => {
        countSource.run({ key });
        countUnknown.run({ key });
        countWords.run({ key });
        addSpellings.run({ key });
        add(key, owners);
    };

    return {
        count,
        add,
        subtract(key, { projectId, groupId }) {
            project.subtract(key, projectId);
            project.removeEmpty(projectId);
            group.subtract(key, groupId);
            group.removeEmpty(groupId);
        },
        recount(key, owners, change) {
            const { projectId, groupId } = owners;

            project.subtract(key, projectId);
            group.subtract(key, groupId);
            for (const counts of own) {
                counts.run({ key });
            }
            change();
            count(key, owners);
            // Only now, so a word that is still there keeps its place among those that occur as often.
            project.removeEmpty(projectId);
            group.removeEmpty(groupId);
        },
        removeDeleted(key, owners) {
            const { projectId, groupId } = owners;

            project.subtract(key, projectId);
            group.subtract(key, groupId);
            for (const removal of deleted) {
                removal.run({ key });
            }
            countSource.run({ key });
            countUnknown.run({ key });
            add(key, owners);
            project.removeEmpty(projectId);
            group.removeEmpty(groupId);
        }
    };
}

function ownerCounts(
    db: DatabaseSync,
    table: 'project_words' | 'group_words',
    column: 'project_id' | 'group_id'
) {
    const wordsOfSource = `
        SELECT ifnull(word_id, 0) AS word_id, ifnull(unrecognized, '') AS unrecognized,
            count(*) AS count,
            count(*) * 1.0 / (SELECT total FROM source_counts WHERE source_key = :key) AS share,
            min(place) AS place
        FROM (${OCCURRENCES}) GROUP BY 1, 2
    `;
    const add = db.prepare(`
        INSERT INTO ${table} (${column}, word_id, unrecognized, count, share, sources)
        SELECT :owner, word_id, unrecognized, count, share, 1 FROM (${wordsOfSource}) WHERE true
        ORDER BY place
        ON CONFLICT DO UPDATE SET count = count + excluded.count, share = share + excluded.share,
            sources = sources + 1
    `);
    const subtract = db.prepare(`
        UPDATE ${table} SET count = ${table}.count - gone.count, share = ${table}.share - gone.share,
            sources = sources - 1
        FROM (${wordsOfSource}) AS gone
        WHERE ${column} = :owner AND ${table}.word_id = gone.word_id
            AND ${table}.unrecognized = gone.unrecognized
    `);
    const removeEmpty = db.prepare(`DELETE FROM ${table} WHERE ${column} = ? AND count = 0`);

    return {
        add(key: Key, owner: string | null | undefined) {
            if (typeof owner === 'string') {
                add.run({ key, owner });
            }
        },
        subtract(key: Key, owner: string | null | undefined) {
            if (typeof owner === 'string') {
                subtract.run({ key, owner });
            }
        },
        removeEmpty(owner: string | null | undefined) {
            if (typeof owner === 'string') {
                removeEmpty.run(owner);
            }
        }
    };
}
