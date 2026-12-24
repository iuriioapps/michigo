import type { Migration } from './index';

export const projects: Migration = {
    version: 1,
    up(db) {
        db.exec(`
            CREATE TABLE projects (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                created_at INTEGER NOT NULL
            ) STRICT
        `);
    }
};
