import type { Migration } from './index';

/**
 * A Source with what the learner added, unchanged, and the text that was read from it. The order of
 * the Lines and Sentences is the order of their ids. The text between two Sentences of a Line is blank.
 */
export const sources: Migration = {
    version: 3,
    up(db) {
        db.exec(`
            -- Hides a Project from the moment it is deleted, while its Sources go one by one. 2 also takes its
            -- untouched words.
            ALTER TABLE projects ADD COLUMN deleted INTEGER NOT NULL DEFAULT 0;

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
            CREATE INDEX sentences_line ON sentences (line_id)
        `);
    }
};
