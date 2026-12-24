import type { Migration } from './index';

/** What has changed in the user dictionary, so that a Source knows whether it has to be read again. */
export const userWordChanges: Migration = {
    version: 7,
    up(db) {
        db.exec(`
            -- The revision of the user dictionary is the last id.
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
            -- The revision that the Source was read with.
            ALTER TABLE source_places ADD COLUMN user_words INTEGER NOT NULL DEFAULT 0
        `);
    }
};
