import type { DatabaseSync } from 'node:sqlite';

import { MichigoError, type SourceWord } from '@michigo/core';
import {
    type EditWordInput,
    PartOfSpeechSchema,
    type MakeWordInput,
    type Word,
    WordSchema
} from '@michigo/core/schemas';
import { partOfSpeechOf } from '@michigo/vocab';

import { fold } from '../fold';
import { createWordFinder } from '../sources/words';
import { inTransaction } from '../transaction';

/** The classes in the order in which the app lists them. */
const classes = (rows: readonly Record<string, unknown>[]) => {
    const found = new Set(rows.map(({ value }) => partOfSpeechOf(String(value))));

    return PartOfSpeechSchema.options.filter(option => found.has(option));
};

/** The keys for search and for the order. A word without a reading is sorted by its text, as a piece is. */
const keysOf = (text: string, reading: string) =>
    [`${fold(text)}\n${fold(reading)}\n`, fold(reading === '' ? text : reading)] as const;

/** Reads one word, and changes what the learner says about it. */
export function createWordEditor(db: DatabaseSync, now: () => number) {
    const find = db.prepare(`
        SELECT id, known, CASE user_words.promoted WHEN 1 THEN 'promoted' WHEN 0 THEN 'compound' ELSE 'word' END AS kind,
            chosen_parts_of_speech IS NOT NULL AS changed,
            ifnull(translation, '') AS translation, ifnull(note, '') AS note
        FROM words LEFT JOIN personal_dictionary ON personal_dictionary.word_id = id
        LEFT JOIN user_words ON user_words.word_id = id WHERE id = ? AND NOT deleted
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

    const findUserWord = db.prepare('SELECT word_id AS id FROM user_words WHERE text = ?');
    const addWord = db.prepare(
        'INSERT INTO words (search_key, reading_key, created_at) VALUES (?, ?, ?)'
    );
    const addSpelling = db.prepare(
        'INSERT INTO spellings (word_id, text, reading) VALUES (?, ?, ?)'
    );
    // Most words that a learner makes are nouns, and the learner can correct it.
    const addNoun = db.prepare("INSERT INTO parts_of_speech (word_id, value) VALUES (?, '名詞')");
    const setReading = db.prepare('UPDATE spellings SET reading = ? WHERE word_id = ?');
    const setKeys = db.prepare('UPDATE words SET search_key = ?, reading_key = ? WHERE id = ?');
    const addUserWord = db.prepare(
        'INSERT INTO user_words (text, word_id, promoted) VALUES (?, ?, ?)'
    );

    const findWord = createWordFinder(db, now);
    const lastId = db.prepare('SELECT ifnull(max(id), 0) AS id FROM words');
    const keep = db.prepare('UPDATE words SET added = 1 WHERE id = ?');

    function make({ kind, text, reading }: MakeWordInput): number {
        const found = findUserWord.get(text)?.['id'];

        if (found !== undefined) {
            return Number(found);
        }
        const id = Number(addWord.run(...keysOf(text, reading), now()).lastInsertRowid);

        addSpelling.run(id, text, reading);
        addNoun.run(id);
        addUserWord.run(text, id, kind === 'promoted' ? 1 : 0);

        return id;
    }

    return {
        get,
        make: (input: MakeWordInput) => inTransaction(db, () => make(input)),
        add: (words: readonly SourceWord[]) =>
            inTransaction(db, () => {
                const before = Number(lastId.get()?.['id']);
                const ids = words.map(word =>
                    word.kind === 'unrecognized'
                        ? make({ kind: 'promoted', text: word.text, reading: '' })
                        : findWord(word).wordId
                );

                for (const id of ids) {
                    keep.run(id);
                }

                return new Set(ids.filter(id => Number(id) > before)).size;
            }),
        edit({ id, partsOfSpeech, translation, note, reading }: EditWordInput): void {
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
                if (reading !== undefined) {
                    if (word.kind === 'word') {
                        // The tokenizer finds it by its reading.
                        throw new MichigoError('word.fixedReading');
                    }
                    setReading.run(reading, id);
                    setKeys.run(...keysOf(word.spellings[0]?.text ?? '', reading), id);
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
