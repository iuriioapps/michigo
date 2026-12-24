import type { Migration } from './index';

/**
 * The groups of a Project and the place of each Source. The place has a table of its own, because a new
 * column would stand behind the content of the Source, and SQLite walks through that content to reach it.
 */
export const groups: Migration = {
    version: 6,
    up(db) {
        db.exec(`
            CREATE TABLE source_groups (
                id TEXT PRIMARY KEY,
                project_id TEXT NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
                name TEXT NOT NULL,
                position INTEGER NOT NULL,
                collapsed INTEGER NOT NULL DEFAULT 0
            ) STRICT;
            CREATE INDEX source_groups_project ON source_groups (project_id);

            CREATE TABLE source_places (
                source_key INTEGER PRIMARY KEY REFERENCES sources (key) ON DELETE CASCADE,
                -- NULL is Ungrouped.
                group_id TEXT REFERENCES source_groups (id) ON DELETE SET NULL,
                position INTEGER NOT NULL
            ) STRICT;
            CREATE INDEX source_places_group ON source_places (group_id);
            INSERT INTO source_places (source_key, position) SELECT key, key FROM sources;

            -- The same for a group as project_words for its Project.
            CREATE TABLE group_words (
                id INTEGER PRIMARY KEY,
                group_id TEXT NOT NULL REFERENCES source_groups (id) ON DELETE CASCADE,
                word_id INTEGER NOT NULL,
                unrecognized TEXT NOT NULL,
                count INTEGER NOT NULL,
                share REAL NOT NULL,
                UNIQUE (group_id, word_id, unrecognized)
            ) STRICT
        `);
    }
};
