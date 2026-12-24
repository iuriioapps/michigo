import type { DatabaseSync } from 'node:sqlite';

// Each occurrence of one Source, with its place in the reading order. A Sentence is shorter than the factor.
const OCCURRENCES = `
    SELECT word_id, unrecognized, sentence_id * 1000000 + occurrences.offset AS place
    FROM lines
    JOIN sentences ON line_id = lines.id
    JOIN occurrences ON sentence_id = sentences.id
    WHERE source_key = :key
`;

/** Adds the counts of a Source that was just saved. It belongs in the transaction that saves it. */
export function createSourceCounter(
    db: DatabaseSync
): (source: { key: number | bigint; projectId: string }) => void {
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
    const countProject = db.prepare(`
        INSERT INTO project_words (project_id, word_id, unrecognized, count, share)
        SELECT :projectId, ifnull(word_id, 0), ifnull(unrecognized, ''), count(*),
            count(*) * 1.0 / (SELECT total FROM source_counts WHERE source_key = :key)
        FROM (${OCCURRENCES}) WHERE true
        GROUP BY word_id, unrecognized ORDER BY min(place)
        ON CONFLICT DO UPDATE SET count = count + excluded.count, share = share + excluded.share
    `);

    return ({ key, projectId }) => {
        countSource.run({ key });
        countUnknown.run({ key });
        countWords.run({ key });
        countProject.run({ key, projectId });
    };
}
