import type { DatabaseSync, SQLOutputValue } from 'node:sqlite';

import { type WordPage, WordPageSchema, type WordQuery } from '@michigo/core/schemas';

type Scope = WordQuery['scope']['kind'];

const ownerWords = (owner: 'project' | 'group') => `
    SELECT id AS place, word_id, unrecognized, count AS occurrences, sources FROM ${owner}_words WHERE ${owner}_id = :id
`;

// The words of each Scope. `place` puts the words in the order of their first appearance.
const WORDS: Record<Scope, string> = {
    project: ownerWords('project'),
    group: ownerWords('group'),
    source: `
        SELECT min(sentence_id * 1000000 + occurrences.offset) AS place, ifnull(word_id, 0) AS word_id,
            ifnull(unrecognized, '') AS unrecognized, count(*) AS occurrences, 1 AS sources
        FROM sources
        JOIN lines ON source_key = sources.key
        JOIN sentences ON line_id = lines.id
        JOIN occurrences ON sentence_id = sentences.id
        WHERE sources.id = :id GROUP BY 2, 3
    `
};

// The first Gap words are the first unknown words in this order, and Coverage says how many.
const DEFAULT_ORDER = 'occurrences DESC, place';

const FILTERS: Record<WordQuery['known'], string> = {
    all: '',
    known: 'AND known',
    unknown: 'AND NOT ifnull(known, 0)',
    gap: `AND NOT ifnull(known, 0) ORDER BY ${DEFAULT_ORDER} LIMIT :gapWords`
};

// shortcut: the reading of the word and not of its Spelling, in code point order. A piece goes by its
// text, and a word that the learner added comes first, until the words have a search key (#180).
const READING = 'ifnull(lexeme_reading, ifnull(lexeme, unrecognized))';
const SORTS: Record<WordQuery['sort']['by'], string> = {
    occurrences: 'occurrences',
    sources: 'sources',
    word: READING,
    reading: READING,
    known: 'ifnull(known, 0)'
};

const matching = ({ scope, known }: WordQuery) => `
    SELECT scoped.*, known, lexeme, lexeme_reading
    FROM (${WORDS[scope.kind]}) AS scoped LEFT JOIN words ON words.id = word_id
    -- An occurrence of a deleted word is no word.
    WHERE (words.id IS NOT NULL OR unrecognized <> '') ${FILTERS[known]}
`;

/** Reads a window of the words of a Scope, sorted and filtered. */
export function createWordList(db: DatabaseSync) {
    return (query: WordQuery, gapWords: number): WordPage => {
        const { scope, sort, offset, limit } = query;
        const input = { id: scope.id, ...(query.known === 'gap' ? { gapWords } : {}) };
        const order = `ORDER BY ${SORTS[sort.by]} ${sort.desc ? 'DESC' : 'ASC'}, ${DEFAULT_ORDER}`;
        // One read of the words, because those of a long novel take a while to count.
        const rows = db
            .prepare(
                `WITH matching AS MATERIALIZED (${matching(query)})
                SELECT counts.*, page.*, text, reading FROM (
                    SELECT count(*) AS total,
                        count(*) FILTER (WHERE unrecognized <> '') AS total_unrecognized
                    FROM matching
                ) AS counts LEFT JOIN (
                    SELECT * FROM matching ${order} LIMIT :limit OFFSET :offset
                ) AS page ON true
                -- The most frequent Spelling of all Sources.
                LEFT JOIN spellings ON spellings.id = (
                    SELECT id FROM spellings WHERE spellings.word_id = page.word_id
                    ORDER BY count DESC, id LIMIT 1
                )
                ${order}`
            )
            .all({ ...input, limit, offset });
        const [first] = rows;

        return WordPageSchema.parse({
            total: first?.['total'],
            unrecognized: first?.['total_unrecognized'],
            // A window after the last word has only the counts.
            rows: rows.filter(row => row['place'] !== null).map(rowOf)
        });
    };
}

function rowOf(row: Record<string, SQLOutputValue>): unknown {
    const shared = {
        occurrences: row['occurrences'],
        sources: row['sources'],
        known: row['known'] === 1
    };

    return row['word_id'] === 0
        ? { ...shared, text: row['unrecognized'] }
        : {
              ...shared,
              wordId: row['word_id'],
              text: row['text'],
              reading: row['reading']
          };
}
