import {
    type ReadSource,
    type SourceInput,
    type SourceWord,
    type SourceWords,
    readSource
} from '@michigo/source';
import type { Piece, ReadText, TokenizerClient } from '@michigo/tokenizer';

type SourceWithWords = ReadSource & SourceWords;

/** Has the tokenizer process read a Source: its `run` is `runReadSource`. */
export async function readInTokenizer(
    tokenizer: Pick<TokenizerClient, 'run'>,
    input: SourceInput,
    actionId: string | undefined
): Promise<SourceWithWords> {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the answer of `runReadSource`.
    return (await tokenizer.run(input, actionId)) as SourceWithWords;
}

/** The other end of `readInTokenizer`. */
export function runReadSource(input: unknown, readText: ReadText): SourceWithWords {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- only `readInTokenizer` calls `run`.
    return readSourceWords(input as SourceInput, readText);
}

/** Reads the text of a Source and finds the words of its Sentences. Runs in the tokenizer process. */
export function readSourceWords(input: SourceInput, readText: ReadText): SourceWithWords {
    const source = readSource(input);
    const words: SourceWord[] = [];
    const places = new Map<string, number>();
    const occurrences: number[] = [];

    const placeOf = (word: SourceWord) => {
        const key = Object.values(word).join('\t');
        const known = places.get(key);
        if (known !== undefined) {
            return known;
        }
        places.set(key, words.length);

        return words.push(word) - 1;
    };

    for (const [sentence, { text }] of source.lines.flatMap(line => line.sentences).entries()) {
        for (const piece of readText(text)) {
            occurrences.push(sentence, piece.start, piece.length, placeOf(toWord(piece, text)));
        }
    }

    return { ...source, words, occurrences: Int32Array.from(occurrences) };
}

function toWord(piece: Piece, sentence: string): SourceWord {
    const text = sentence.slice(piece.start, piece.start + piece.length);

    switch (piece.kind) {
        case 'userWord': {
            return { kind: 'userWord', text };
        }
        case 'unrecognized': {
            return { kind: 'unrecognized', text, joined: piece.joined };
        }
        default: {
            const { lexeme, lexemeReading, spelling, spellingReading, partOfSpeech } = piece;

            return {
                kind: 'lexeme',
                lexeme,
                lexemeReading,
                spelling,
                spellingReading,
                partOfSpeech: partOfSpeech.join('-')
            };
        }
    }
}
