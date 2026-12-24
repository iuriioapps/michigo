import type { DatabaseSync } from 'node:sqlite';

import type { SourceWord } from '@michigo/source';

/** What an occurrence refers to. */
export interface SavedWord {
    readonly wordId: number | null;
    readonly spellingId: number | null;
    readonly unrecognized: string | null;
    readonly joined: 0 | 1;
}

/** Finds a word in the Word Bank, or adds it with its Spelling and its Part of speech. */
export function createWordFinder(
    db: DatabaseSync,
    now: () => number
): (word: SourceWord) => SavedWord {
    const addWord = db.prepare(
        'INSERT INTO words (lexeme, lexeme_reading, created_at) VALUES (?, ?, ?)'
    );
    const findWord = db.prepare('SELECT id FROM words WHERE lexeme = ? AND lexeme_reading = ?');
    const addSpelling = db.prepare(
        'INSERT INTO spellings (word_id, text, reading) VALUES (?, ?, ?)'
    );
    const findSpelling = db.prepare(
        'SELECT id FROM spellings WHERE word_id = ? AND text = ? AND reading = ?'
    );
    const addPartOfSpeech = db.prepare(`
        INSERT INTO parts_of_speech (word_id, value) VALUES (?, ?) ON CONFLICT DO NOTHING
    `);
    const findUserWord = db.prepare(`
        SELECT user_words.word_id AS wordId, spellings.id AS spellingId
        FROM user_words JOIN spellings USING (word_id) WHERE user_words.text = ?
    `);

    return word => {
        if (word.kind === 'unrecognized') {
            return unrecognized(word.text, word.joined);
        }
        if (word.kind === 'userWord') {
            const found = findUserWord.get(word.text);

            // The learner can delete a Compound while a Source that holds it is read.
            return found === undefined
                ? unrecognized(word.text, false)
                : saved(Number(found['wordId']), Number(found['spellingId']));
        }
        const { lexeme, lexemeReading, spelling, spellingReading, partOfSpeech } = word;

        // An insert that finds the word there would still use up an id.
        const wordId = Number(
            findWord.get(lexeme, lexemeReading)?.['id'] ??
                addWord.run(lexeme, lexemeReading, now()).lastInsertRowid
        );
        const spellingId = Number(
            findSpelling.get(wordId, spelling, spellingReading)?.['id'] ??
                addSpelling.run(wordId, spelling, spellingReading).lastInsertRowid
        );

        addPartOfSpeech.run(wordId, partOfSpeech);

        return saved(wordId, spellingId);
    };
}

const saved = (wordId: number, spellingId: number): SavedWord => ({
    wordId,
    spellingId,
    unrecognized: null,
    joined: 0
});

const unrecognized = (text: string, joined: boolean): SavedWord => ({
    wordId: null,
    spellingId: null,
    unrecognized: text,
    joined: joined ? 1 : 0
});
