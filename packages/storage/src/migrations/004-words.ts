import type { Migration } from './index';

/**
 * The Word Bank, and one row for each occurrence of a word in a Sentence.
 *
 * An id of a word or a Spelling is never used twice: files outside the database carry the first, and an
 * occurrence keeps the second after its word is deleted. Offsets count UTF-16 units, so cut the text in
 * JavaScript: `substr()` counts characters. An occurrence
 * holds its word next to its Spelling: a count over the whole library through the Spellings takes six
 * times as long. One with no word is Unrecognized and holds its text, or its word was deleted.
 */
export const words: Migration = {
    version: 4,
    up(db) {
        db.exec(`
            CREATE TABLE words (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                lexeme TEXT,
                lexeme_reading TEXT,
                known INTEGER NOT NULL DEFAULT 0 CHECK (known IN (0, 1)),
                created_at INTEGER NOT NULL,
                UNIQUE (lexeme, lexeme_reading)
            ) STRICT;

            CREATE TABLE spellings (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                word_id INTEGER NOT NULL REFERENCES words (id) ON DELETE CASCADE,
                text TEXT NOT NULL,
                reading TEXT NOT NULL,
                UNIQUE (word_id, text, reading)
            ) STRICT;

            CREATE TABLE parts_of_speech (
                word_id INTEGER NOT NULL REFERENCES words (id) ON DELETE CASCADE,
                value TEXT NOT NULL,
                PRIMARY KEY (word_id, value)
            ) STRICT, WITHOUT ROWID;

            CREATE TABLE user_words (
                text TEXT PRIMARY KEY,
                word_id INTEGER NOT NULL UNIQUE REFERENCES words (id) ON DELETE CASCADE
            ) STRICT;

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
            CREATE INDEX occurrences_word ON occurrences (word_id)
        `);
    }
};
