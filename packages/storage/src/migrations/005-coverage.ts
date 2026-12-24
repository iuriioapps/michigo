import type { Migration } from './index';

/**
 * The counts that Coverage is made of. Counting 6 million occurrences takes 10 seconds or more, so the
 * numbers are kept: saving a Source adds its own, and the trigger follows each change of Known.
 *
 * `share` adds up what the word takes of each Source, from 0 to 1. It gives the Gap words of a Project
 * that shows the average of its Sources. `source_unknown` has how many unknown words occur once, twice
 * and so on, from which the Gap words of a Source follow without a look at its words. The ids of
 * `project_words` are in the order of the first appearance in the Project. A word that left the Project and
 * came back appears where it came back.
 *
 * No release has saved a Source yet, so none is counted here. Versions 3 to 6 go out together.
 */
export const coverage: Migration = {
    version: 5,
    up(db) {
        db.exec(`
            ALTER TABLE projects ADD COLUMN counting TEXT NOT NULL DEFAULT 'pooled'
                CHECK (counting IN ('pooled', 'average'));
            -- In percent. Without one, the Project uses the target of the settings.
            ALTER TABLE projects ADD COLUMN target INTEGER CHECK (target BETWEEN 1 AND 100);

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
                UNIQUE (project_id, word_id, unrecognized)
            ) STRICT;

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
            END
        `);
    }
};
