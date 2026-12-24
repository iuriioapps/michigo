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
    /** Drops the counts of the Source itself, so that it can be counted again. Its Lines must still be there. */
    forget(key: Key): void;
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
    const counter: Omit<SourceCounter, 'count'> = {
        add(key, { projectId, groupId }) {
            project.add(key, projectId);
            group.add(key, groupId);
        },
        subtract(key, { projectId, groupId }) {
            project.subtract(key, projectId);
            group.subtract(key, groupId);
        },
        forget(key) {
            for (const counts of own) {
                counts.run({ key });
            }
        }
    };

    return {
        ...counter,
        count(key, owners) {
            countSource.run({ key });
            countUnknown.run({ key });
            countWords.run({ key });
            addSpellings.run({ key });
            counter.add(key, owners);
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
                removeEmpty.run(owner);
            }
        }
    };
}
