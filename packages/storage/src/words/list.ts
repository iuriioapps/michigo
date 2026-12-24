import type { DatabaseSync, SQLOutputValue } from 'node:sqlite';

import {
    type FilterValues,
    FilterValuesSchema,
    type PartOfSpeech,
    PartOfSpeechSchema,
    type WordExport,
    WordKindSchema,
    type WordPage,
    WordPageSchema,
    type WordQuery,
    type WordView
} from '@michigo/core/schemas';
import { csvOf, partOfSpeechOf } from '@michigo/vocab';

import { fold } from '../fold';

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
    `,
    // A Source is in one Project, so the Sources of the Projects add up. A join of the two takes twice as long.
    wordBank: `
        SELECT word_id AS place, word_id, '' AS unrecognized, sum(count) AS occurrences, sum(sources) AS sources
        FROM (
            SELECT id AS word_id, 0 AS count, 0 AS sources FROM words
            UNION ALL
            SELECT word_id, count, sources FROM project_words
            WHERE word_id <> 0 AND project_id IN (SELECT id FROM projects WHERE NOT deleted)
        ) GROUP BY word_id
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

// shortcut: the reading of the word, which can differ from the one of its Spelling on display (日本).
const SORTS: Record<WordQuery['sort']['by'], string> = {
    occurrences: 'occurrences',
    sources: 'sources',
    word: 'reading_key',
    reading: 'reading_key',
    known: 'ifnull(known, 0)'
};

const KIND = `CASE WHEN word_id = 0 THEN 'unrecognized'
    WHEN word_id IN (SELECT word_id FROM user_words WHERE NOT promoted) THEN 'compound' ELSE 'word' END`;

/** The search text as the keys have it. It is one line, so it cannot span two fields. */
const searchOf = ({ search = '' }: WordView) => fold(search.replaceAll('\n', ' ')).trim();

/** The filters of a view, for the rows that it lists without them. */
function filtersOf(view: WordView): string {
    const conditions = [
        ...(searchOf(view) === ''
            ? []
            : [
                  `(instr(search_key, :search) > 0 OR word_id IN (
                      SELECT word_id FROM personal_dictionary WHERE instr(key, :search) > 0
                  ))`
              ]),
        ...(view.partOfSpeech === undefined
            ? []
            : [
                  `word_id IN (
                      SELECT word_id FROM word_classes
                      WHERE value IN (SELECT value FROM json_each(:partOfSpeech))
                  )`
              ]),
        ...(view.kind === undefined ? [] : [`${KIND} IN (SELECT value FROM json_each(:kind))`])
    ];

    return conditions.length === 0 ? '' : `WHERE ${conditions.join(' AND ')}`;
}

/** Statements about the words of a view. The Gap words are chosen first, so no filter changes them. */
export function createWordView(db: DatabaseSync) {
    const partsOfSpeech = db.prepare('SELECT DISTINCT value FROM word_classes');

    return (view: WordView, gapWords: number) => {
        const { scope, known, partOfSpeech, kind } = view;
        const search = searchOf(view);

        return {
            matching: `
                SELECT place, word_id, unrecognized, occurrences, sources, known, reading_key FROM (
                    SELECT scoped.*, known, ifnull(reading_key, pieces.key) AS reading_key,
                        ifnull(search_key, pieces.key) AS search_key
                    FROM (${WORDS[scope.kind]}) AS scoped LEFT JOIN words ON words.id = word_id
                    LEFT JOIN pieces ON pieces.text = unrecognized
                    WHERE deleted IS NOT 1 ${FILTERS[known]}
                ) ${filtersOf(view)}
            `,
            input: {
                ...(scope.kind === 'wordBank' ? {} : { id: scope.id }),
                ...(known === 'gap' ? { gapWords } : {}),
                ...(search === '' ? {} : { search }),
                ...(partOfSpeech === undefined
                    ? {}
                    : {
                          partOfSpeech: JSON.stringify(
                              partsOfSpeech
                                  .all()
                                  .map(({ value }) => String(value))
                                  .filter(value => partOfSpeech.includes(partOfSpeechOf(value)))
                          )
                      }),
                ...(kind === undefined ? {} : { kind: JSON.stringify(kind) })
            }
        };
    };
}

/** Counts the values of each filter among the words of a view. */
export function createFilterValues(db: DatabaseSync) {
    const viewOf = createWordView(db);

    return (view: WordView, gapWords: number): FilterValues => {
        const byKind = viewOf({ ...view, kind: undefined }, gapWords);
        const byPartOfSpeech = viewOf({ ...view, partOfSpeech: undefined }, gapWords);
        const kinds = db
            .prepare(
                `SELECT ${KIND} AS value, count(*) AS count FROM (${byKind.matching}) GROUP BY 1`
            )
            .all(byKind.input);
        // The words with the same values together, because a word can have two values of one class.
        const values = db
            .prepare(
                `SELECT value, count(*) AS count FROM (
                    SELECT group_concat(value) AS value FROM (${byPartOfSpeech.matching})
                    JOIN word_classes USING (word_id) GROUP BY word_id
                ) GROUP BY value`
            )
            .all(byPartOfSpeech.input);
        const classes = new Map<PartOfSpeech, number>();

        for (const { value, count } of values) {
            for (const name of new Set(String(value).split(',').map(partOfSpeechOf))) {
                classes.set(name, (classes.get(name) ?? 0) + Number(count));
            }
        }

        return FilterValuesSchema.parse({
            partOfSpeech: PartOfSpeechSchema.options
                .map(value => ({ value, count: classes.get(value) ?? 0 }))
                .filter(({ count }) => count > 0),
            kind: WordKindSchema.options.flatMap(value =>
                kinds.filter(row => row['value'] === value)
            )
        });
    };
}

const orderOf = ({ sort }: Pick<WordQuery, 'sort'>) =>
    `ORDER BY ${SORTS[sort.by]} ${sort.desc ? 'DESC' : 'ASC'}, ${DEFAULT_ORDER}`;

// The most frequent Spelling of all Sources.
const displayed = (words: string) => `LEFT JOIN spellings ON spellings.id = (
    SELECT id FROM spellings WHERE spellings.word_id = ${words}.word_id
    ORDER BY count DESC, id LIMIT 1
)`;

/** Writes all words of a view as CSV, in one read so that no change comes in between. */
export function createWordExport(db: DatabaseSync) {
    const viewOf = createWordView(db);

    return (query: WordExport, gapWords: number) => {
        const { matching, input } = viewOf(query, gapWords);
        const rows = db
            .prepare(
                `SELECT ifnull(text, unrecognized) AS text, ifnull(reading, '') AS reading, known,
                    occurrences, ifnull(translation, '') AS translation, ifnull(note, '') AS note,
                    ifnull((
                        SELECT group_concat(value, ';' ORDER BY value) FROM parts_of_speech
                        WHERE parts_of_speech.word_id = matching.word_id
                    ), '') AS part_of_speech
                FROM (${matching}) AS matching ${displayed('matching')}
                LEFT JOIN personal_dictionary ON personal_dictionary.word_id = matching.word_id
                ${orderOf(query)}`
            )
            .all(input);

        return {
            csv: csvOf(
                rows.map(row => ({
                    text: String(row['text']),
                    reading: String(row['reading']),
                    known: row['known'] === 1,
                    translation: String(row['translation']),
                    note: String(row['note']),
                    partOfSpeech: String(row['part_of_speech']),
                    occurrences: Number(row['occurrences'])
                })),
                query.scope.kind !== 'wordBank'
            ),
            count: rows.length
        };
    };
}

/** Reads a window of the words of a Scope, sorted and filtered. */
export function createWordList(db: DatabaseSync) {
    const viewOf = createWordView(db);

    return (query: WordQuery, gapWords: number): WordPage => {
        const { offset, limit } = query;
        const { matching, input } = viewOf(query, gapWords);
        const order = orderOf(query);
        // One read of the words, because those of a long novel take a while to count.
        const rows = db
            .prepare(
                `WITH matching AS MATERIALIZED (${matching})
                SELECT counts.*, page.*, text, reading FROM (
                    SELECT count(*) AS total,
                        count(*) FILTER (WHERE unrecognized <> '') AS total_unrecognized
                    FROM matching
                ) AS counts LEFT JOIN (
                    SELECT * FROM matching ${order} LIMIT :limit OFFSET :offset
                ) AS page ON true
                ${displayed('page')}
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
