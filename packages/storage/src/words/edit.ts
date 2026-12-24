import type { DatabaseSync } from 'node:sqlite';

import { MichigoError } from '@michigo/core';
import {
    type EditWordInput,
    PartOfSpeechSchema,
    type Word,
    WordSchema
} from '@michigo/core/schemas';
import { partOfSpeechOf } from '@michigo/vocab';

import { fold } from '../fold';
import { inTransaction } from '../transaction';

/** The classes in the order in which the app lists them. */
const classes = (rows: readonly Record<string, unknown>[]) => {
    const found = new Set(rows.map(({ value }) => partOfSpeechOf(String(value))));

    return PartOfSpeechSchema.options.filter(option => found.has(option));
};

/** Reads one word, and changes what the learner says about it. */
export function createWordEditor(db: DatabaseSync) {
    const find = db.prepare(`
        SELECT id, known, chosen_parts_of_speech IS NOT NULL AS changed,
            ifnull(translation, '') AS translation, ifnull(note, '') AS note
        FROM words LEFT JOIN personal_dictionary ON word_id = id WHERE id = ? AND NOT deleted
    `);
    const spellingsOf = db.prepare(
        'SELECT id, text, reading FROM spellings WHERE word_id = ? ORDER BY id'
    );
    const classesOf = db.prepare('SELECT value FROM word_classes WHERE word_id = ?');
    const tokenizerClassesOf = db.prepare('SELECT value FROM parts_of_speech WHERE word_id = ?');
    const choose = db.prepare('UPDATE words SET chosen_parts_of_speech = ? WHERE id = ?');
    const write = db.prepare(`
        INSERT INTO personal_dictionary (word_id, translation, note, key) VALUES (?, ?, ?, ?)
        ON CONFLICT DO UPDATE SET
            translation = excluded.translation, note = excluded.note, key = excluded.key
    `);
    const erase = db.prepare('DELETE FROM personal_dictionary WHERE word_id = ?');

    function get(id: number): Word {
        const word = find.get(id);

        if (word === undefined) {
            throw new MichigoError('word.notFound');
        }

        return WordSchema.parse({
            ...word,
            known: word['known'] === 1,
            spellings: spellingsOf.all(id),
            partsOfSpeech: classes(classesOf.all(id)),
            partsOfSpeechChanged: word['changed'] === 1
        });
    }

    return {
        get,
        edit({ id, partsOfSpeech, translation, note }: EditWordInput): void {
            inTransaction(db, () => {
                const word = get(id);
                const text = {
                    translation: translation ?? word.translation,
                    note: note ?? word.note
                };

                if (text.translation === '' && text.note === '') {
                    erase.run(id);
                } else {
                    write.run(id, text.translation, text.note, fold(text.translation));
                }
                if (partsOfSpeech !== undefined) {
                    const chosen = JSON.stringify(
                        PartOfSpeechSchema.options.filter(option => partsOfSpeech?.includes(option))
                    );
                    const isSame = chosen === JSON.stringify(classes(tokenizerClassesOf.all(id)));

                    choose.run(partsOfSpeech === null || isSame ? null : chosen, id);
                }
            });
        }
    };
}
