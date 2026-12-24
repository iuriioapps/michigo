import type { DatabaseSync } from 'node:sqlite';

import { MichigoError } from '@michigo/core';
import { WordSchema } from '@michigo/core/schemas';
import type { WordStore } from '@michigo/vocab';

import { inTransaction } from '../transaction';

export function createWordStore(db: DatabaseSync): WordStore {
    const get = db.prepare('SELECT id, known FROM words WHERE id = ?');
    const spellingsOf = db.prepare(
        'SELECT id, text, reading FROM spellings WHERE word_id = ? ORDER BY id'
    );
    const knownIn = db.prepare(`
        SELECT DISTINCT words.id FROM sources
        JOIN lines ON source_key = sources.key
        JOIN sentences ON line_id = lines.id
        JOIN occurrences ON sentence_id = sentences.id
        JOIN words ON words.id = word_id
        WHERE sources.id = ? AND known
    `);
    const setKnown = db.prepare('UPDATE words SET known = ? WHERE id = ?');
    const revision = db.prepare('SELECT ifnull(max(id), 0) AS id FROM user_word_changes');
    const userWords = db.prepare('SELECT text FROM user_words ORDER BY text');

    return {
        async get(id) {
            const word = get.get(id);

            if (word === undefined) {
                throw new MichigoError('word.notFound');
            }

            return WordSchema.parse({
                ...word,
                known: word['known'] === 1,
                spellings: spellingsOf.all(id)
            });
        },
        knownIn: async sourceId => knownIn.all(sourceId).map(row => Number(row['id'])),
        // shortcut: one transaction, which takes seconds for 50,000 words in many Sources, until a screen
        // marks that many (#179).
        async setKnown({ ids, known }) {
            inTransaction(db, () => {
                for (const id of ids) {
                    setKnown.run(known ? 1 : 0, id);
                }
            });
        },
        userWords: async () => ({
            texts: userWords.all().map(row => String(row['text'])),
            revision: Number(revision.get()?.['id'])
        })
    };
}
