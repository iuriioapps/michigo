import type { DatabaseSync } from 'node:sqlite';

import type { WordStore } from '@michigo/vocab';

import { inTransaction } from '../transaction';

export function createWordStore(db: DatabaseSync): WordStore {
    const setKnown = db.prepare('UPDATE words SET known = ? WHERE id = ?');
    const userWords = db.prepare('SELECT text FROM user_words ORDER BY text');

    return {
        async setKnown({ ids, known }) {
            inTransaction(db, () => {
                for (const id of ids) {
                    setKnown.run(known ? 1 : 0, id);
                }
            });
        },
        userWords: async () => userWords.all().map(row => String(row['text']))
    };
}
