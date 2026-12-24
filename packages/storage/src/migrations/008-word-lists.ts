import type { Migration } from './index';

/**
 * Two more counts, for the lists of words: in how many Sources of a Project or a group a word occurs,
 * and how often each Spelling occurs, because a list shows the most frequent one. Counting either for a
 * page of common words means a read of a million occurrences.
 *
 * No release has saved a Source yet, so none is counted here. Versions 3 to 8 go out together.
 */
export const wordLists: Migration = {
    version: 8,
    up(db) {
        db.exec(`
            ALTER TABLE project_words ADD COLUMN sources INTEGER NOT NULL DEFAULT 0;
            ALTER TABLE group_words ADD COLUMN sources INTEGER NOT NULL DEFAULT 0;
            ALTER TABLE spellings ADD COLUMN count INTEGER NOT NULL DEFAULT 0;

            CREATE TRIGGER forget_spellings BEFORE DELETE ON sources BEGIN
                UPDATE spellings SET count = spellings.count - gone.count FROM (
                    SELECT spelling_id, count(*) AS count FROM lines
                    JOIN sentences ON line_id = lines.id
                    JOIN occurrences ON sentence_id = sentences.id
                    WHERE lines.source_key = old.key GROUP BY 1
                ) AS gone
                WHERE id = spelling_id;
            END
        `);
    }
};
