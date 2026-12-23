import type { Migration } from './index';

/** One row of JSON with the settings the learner changed. The others keep their defaults. */
export const settings: Migration = {
    version: 2,
    up(db) {
        db.exec(`
            CREATE TABLE settings (value TEXT NOT NULL CHECK (json_valid(value))) STRICT;
            INSERT INTO settings VALUES ('{}')
        `);
    }
};
