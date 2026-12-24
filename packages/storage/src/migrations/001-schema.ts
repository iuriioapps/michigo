import type { Migration } from './index';

/** The whole schema of v1. Until v1 is released, change it here instead of adding a migration. */
export const schema: Migration = {
    version: 1,
    up(db) {
        for (const part of [PROJECTS, SOURCES, WORDS, COUNTS, COUNT_TRIGGERS]) {
            db.exec(part);
        }
    }
};

const PROJECTS = `
    -- One row of JSON with the settings the learner changed. The others keep their defaults.
    CREATE TABLE settings (value TEXT NOT NULL CHECK (json_valid(value))) STRICT;
    INSERT INTO settings VALUES ('{}');

    CREATE TABLE projects (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        counting TEXT NOT NULL DEFAULT 'pooled' CHECK (counting IN ('pooled', 'average')),
        -- In percent. Without one, the Project uses the target of the settings.
        target INTEGER CHECK (target BETWEEN 1 AND 100),
        -- Hides a Project from the moment it is deleted, while its Sources go one by one. 2 also takes its
        -- untouched words.
        deleted INTEGER NOT NULL DEFAULT 0
    ) STRICT;

    CREATE TABLE source_groups (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        position INTEGER NOT NULL,
        collapsed INTEGER NOT NULL DEFAULT 0
    ) STRICT;
    CREATE INDEX source_groups_project ON source_groups (project_id);
`;

/**
 * A Source with what the learner added, unchanged, and the text that was read from it. The order of
 * the Lines and Sentences is the order of their ids. The text between two Sentences of a Line is blank.
 */
const SOURCES = `
    CREATE TABLE sources (
        key INTEGER PRIMARY KEY,
        id TEXT NOT NULL UNIQUE,
        project_id TEXT NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        format TEXT NOT NULL,
        pipeline_version INTEGER NOT NULL,
        file_name TEXT,
        content ANY NOT NULL
    ) STRICT;
    CREATE INDEX sources_project ON sources (project_id, created_at);

    -- Not in the table above: SQLite writes a whole row again, with its content, when one column changes.
    CREATE TABLE source_places (
        source_key INTEGER PRIMARY KEY REFERENCES sources (key) ON DELETE CASCADE,
        -- NULL is Ungrouped.
        group_id TEXT REFERENCES source_groups (id) ON DELETE SET NULL,
        position INTEGER NOT NULL,
        -- The revision of the user dictionary that the Source was read with.
        user_words INTEGER NOT NULL DEFAULT 0
    ) STRICT;
    CREATE INDEX source_places_group ON source_places (group_id);

    CREATE TABLE lines (
        id INTEGER PRIMARY KEY,
        source_key INTEGER NOT NULL REFERENCES sources (key) ON DELETE CASCADE,
        start_ms INTEGER,
        end_ms INTEGER
    ) STRICT;
    CREATE INDEX lines_source ON lines (source_key);

    CREATE TABLE sentences (
        id INTEGER PRIMARY KEY,
        line_id INTEGER NOT NULL REFERENCES lines (id) ON DELETE CASCADE,
        offset INTEGER NOT NULL,
        text TEXT NOT NULL
    ) STRICT;
    CREATE INDEX sentences_line ON sentences (line_id);
`;

/**
 * The Word Bank, and one row for each occurrence of a word in a Sentence.
 *
 * An id of a word is never used twice, because files outside the database carry it. Offsets count UTF-16
 * units, so cut the text in JavaScript: `substr()` counts characters. An occurrence holds its word next
 * to its Spelling: a count over the whole library through the Spellings takes six times as long. One with
 * no word is Unrecognized and holds its text. The store takes out the occurrences of a word before the word.
 */
const WORDS = `
    CREATE TABLE words (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        lexeme TEXT,
        lexeme_reading TEXT,
        known INTEGER NOT NULL DEFAULT 0 CHECK (known IN (0, 1)),
        created_at INTEGER NOT NULL,
        -- A deleted word has no lexeme, so the next Source that has it adds a new one. The row goes
        -- once no Source has it.
        deleted INTEGER NOT NULL DEFAULT 0 CHECK (deleted IN (0, 1)),
        -- The learner added it by hand, so it stays without a Source.
        added INTEGER NOT NULL DEFAULT 0 CHECK (added IN (0, 1)),
        -- Folded in code, for the search and the sort: each Spelling and reading on a line of its own,
        -- and the reading.
        -- shortcut: a gloss has to join the search key once Dictionaries are stored.
        search_key TEXT NOT NULL,
        reading_key TEXT NOT NULL,
        -- The Part of speech that the learner chose, as a JSON list of the classes of the app. NULL for
        -- the value of the tokenizer, which stays in its own table.
        chosen_parts_of_speech TEXT,
        UNIQUE (lexeme, lexeme_reading)
    ) STRICT;
    CREATE INDEX words_chosen ON words (id) WHERE chosen_parts_of_speech IS NOT NULL;
    CREATE INDEX words_deleted ON words (id) WHERE deleted;

    CREATE TABLE spellings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        word_id INTEGER NOT NULL REFERENCES words (id) ON DELETE CASCADE,
        text TEXT NOT NULL,
        reading TEXT NOT NULL,
        -- How often it occurs. A list shows the most frequent Spelling of each word.
        count INTEGER NOT NULL DEFAULT 0,
        UNIQUE (word_id, text, reading)
    ) STRICT;

    CREATE TABLE parts_of_speech (
        word_id INTEGER NOT NULL REFERENCES words (id) ON DELETE CASCADE,
        value TEXT NOT NULL,
        PRIMARY KEY (word_id, value)
    ) STRICT, WITHOUT ROWID;

    -- The classes of a word: what the learner chose, or else what the tokenizer gave.
    CREATE VIEW word_classes (word_id, value) AS
        SELECT word_id, value FROM parts_of_speech WHERE word_id NOT IN (
            SELECT id FROM words WHERE chosen_parts_of_speech IS NOT NULL
        )
        UNION ALL
        SELECT words.id, value FROM words, json_each(chosen_parts_of_speech)
        WHERE chosen_parts_of_speech IS NOT NULL;

    -- What the learner wrote about a word. A word without a translation and a note has no row.
    CREATE TABLE personal_dictionary (
        word_id INTEGER PRIMARY KEY REFERENCES words (id) ON DELETE CASCADE,
        translation TEXT NOT NULL,
        note TEXT NOT NULL,
        -- The folded translation, for the search.
        key TEXT NOT NULL
    ) STRICT;

    -- The folded text of each Unrecognized piece. One that no Source has any more goes at the next start.
    CREATE TABLE pieces (
        text TEXT PRIMARY KEY,
        key TEXT NOT NULL
    ) STRICT, WITHOUT ROWID;

    CREATE TABLE user_words (
        text TEXT PRIMARY KEY,
        word_id INTEGER NOT NULL UNIQUE REFERENCES words (id) ON DELETE CASCADE,
        -- An Unrecognized piece that the learner made a word, and not a Compound.
        promoted INTEGER NOT NULL CHECK (promoted IN (0, 1))
    ) STRICT;

    -- What has changed in the user dictionary, so that a Source knows whether it has to be read again. The
    -- revision of the user dictionary is the last id.
    CREATE TABLE user_word_changes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        text TEXT NOT NULL
    ) STRICT;
    CREATE TRIGGER user_word_added AFTER INSERT ON user_words BEGIN
        INSERT INTO user_word_changes (text) VALUES (new.text);
    END;
    CREATE TRIGGER user_word_removed AFTER DELETE ON user_words BEGIN
        INSERT INTO user_word_changes (text) VALUES (old.text);
    END;

    CREATE TABLE occurrences (
        sentence_id INTEGER NOT NULL REFERENCES sentences (id) ON DELETE CASCADE,
        offset INTEGER NOT NULL,
        length INTEGER NOT NULL,
        word_id INTEGER REFERENCES words (id) ON DELETE SET NULL,
        -- Goes with its word. A reference would need an index of its own.
        spelling_id INTEGER,
        unrecognized TEXT,
        joined INTEGER NOT NULL,
        PRIMARY KEY (sentence_id, offset)
    ) STRICT, WITHOUT ROWID;
    CREATE INDEX occurrences_word ON occurrences (word_id);
`;

/**
 * The counts that Coverage and the lists of words are made of. Counting 6 million occurrences takes 10
 * seconds or more, so the numbers are kept: saving a Source adds its own, and a trigger follows each
 * change of Known.
 *
 * `share` adds up what the word takes of each Source, from 0 to 1. It gives the Gap words of a Project
 * that shows the average of its Sources. `source_unknown` has how many unknown words occur once, twice
 * and so on, from which the Gap words of a Source follow without a look at its words. The ids of
 * `project_words` are in the order of the first appearance in the Project. A word that left the Project and
 * came back appears where it came back.
 */
const COUNTS = `
    CREATE TABLE source_counts (
        source_key INTEGER PRIMARY KEY REFERENCES sources (key) ON DELETE CASCADE,
        total INTEGER NOT NULL,
        known INTEGER NOT NULL,
        -- Different words, with each Unrecognized piece as one more.
        words INTEGER NOT NULL,
        known_words INTEGER NOT NULL,
        unrecognized INTEGER NOT NULL
    ) STRICT;

    CREATE TABLE source_unknown (
        source_key INTEGER NOT NULL REFERENCES sources (key) ON DELETE CASCADE,
        count INTEGER NOT NULL,
        words INTEGER NOT NULL,
        PRIMARY KEY (source_key, count)
    ) STRICT, WITHOUT ROWID;

    -- A reference to the Source would need a second index of 80 MB, so a trigger removes the rows.
    CREATE TABLE source_words (
        word_id INTEGER NOT NULL,
        source_key INTEGER NOT NULL,
        count INTEGER NOT NULL,
        PRIMARY KEY (word_id, source_key)
    ) STRICT, WITHOUT ROWID;

    -- An Unrecognized piece has the word 0 and its text.
    CREATE TABLE project_words (
        id INTEGER PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
        word_id INTEGER NOT NULL,
        unrecognized TEXT NOT NULL,
        count INTEGER NOT NULL,
        share REAL NOT NULL,
        sources INTEGER NOT NULL,
        UNIQUE (project_id, word_id, unrecognized)
    ) STRICT;
    -- For the clean-up after each change. Without it, that reads every word of the Project.
    CREATE INDEX project_words_empty ON project_words (project_id) WHERE count = 0;

    -- The same for a group.
    CREATE TABLE group_words (
        id INTEGER PRIMARY KEY,
        group_id TEXT NOT NULL REFERENCES source_groups (id) ON DELETE CASCADE,
        word_id INTEGER NOT NULL,
        unrecognized TEXT NOT NULL,
        count INTEGER NOT NULL,
        share REAL NOT NULL,
        sources INTEGER NOT NULL,
        UNIQUE (group_id, word_id, unrecognized)
    ) STRICT;
    CREATE INDEX group_words_empty ON group_words (group_id) WHERE count = 0;
`;

const COUNT_TRIGGERS = `
    CREATE TRIGGER count_known AFTER UPDATE OF known ON words WHEN old.known <> new.known BEGIN
        UPDATE source_counts SET
            known = known + (new.known - old.known) * source_words.count,
            known_words = known_words + new.known - old.known
        FROM source_words
        WHERE word_id = new.id AND source_words.source_key = source_counts.source_key;
        INSERT INTO source_unknown (source_key, count, words)
        SELECT source_key, count, old.known - new.known FROM source_words WHERE word_id = new.id
        ON CONFLICT DO UPDATE SET words = words + excluded.words;
    END;

    -- The store takes a Source out of project_words. With a Project, those rows go too.
    CREATE TRIGGER forget_source BEFORE DELETE ON sources BEGIN
        DELETE FROM source_words WHERE source_key = old.key AND word_id IN (
            SELECT word_id FROM lines
            JOIN sentences ON line_id = lines.id
            JOIN occurrences ON sentence_id = sentences.id
            WHERE lines.source_key = old.key
        );
    END;

    CREATE TRIGGER forget_spellings BEFORE DELETE ON sources BEGIN
        UPDATE spellings SET count = spellings.count - gone.count FROM (
            SELECT spelling_id, count(*) AS count FROM lines
            JOIN sentences ON line_id = lines.id
            JOIN occurrences ON sentence_id = sentences.id
            WHERE lines.source_key = old.key GROUP BY 1
        ) AS gone
        WHERE id = spelling_id;
    END;
`;
