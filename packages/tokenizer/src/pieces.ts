import type { Token } from 'lindera';

interface Span {
    /** Where it starts in the text, in UTF-16 units as `slice` counts them. */
    readonly start: number;
    readonly length: number;
}

/** A word that UniDic knows. A field that UniDic leaves open is empty. */
export interface LexemePiece extends Span {
    readonly kind: 'lexeme';
    /** With `lexemeReading`, the key of the word: 凄い and スゴイ for すごい, 凄い and すげぇ. */
    readonly lexeme: string;
    readonly lexemeReading: string;
    /** The dictionary form as this text writes it: すごい for すごく and for すげぇ. */
    readonly spelling: string;
    readonly spellingReading: string;
    /** How this inflected form is read, in katakana. */
    readonly reading: string;
    /** The levels of UniDic, from wide to narrow, such as 名詞, 固有名詞, 人名. */
    readonly partOfSpeech: readonly string[];
    readonly conjugationType: string;
    readonly conjugationForm: string;
}

/** A Compound or a promoted piece: the word is the text itself. */
export interface UserWordPiece extends Span {
    readonly kind: 'userWord';
}

/** Japanese text that nothing knows. */
export interface UnrecognizedPiece extends Span {
    readonly kind: 'unrecognized';
    /** Made by the katakana join, which mostly finds names. */
    readonly joined: boolean;
}

/** A part of a text that counts in Coverage. The text between two pieces is ignored. */
export type Piece = LexemePiece | UserWordPiece | UnrecognizedPiece;

/** The part of speech that marks a token from the user dictionary. UniDic has none like it. */
export const USER_WORD = 'user';

const PHRASE = /[^ \u3000]+/gu;
const KATAKANA = /^[ァ-ヺー]+$/u;
const JAPANESE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

/** Reads each part between spaces alone: a space often ends a sentence in subtitles. */
export function readPieces(text: string, tokenize: (phrase: string) => readonly Token[]): Piece[] {
    return [...text.matchAll(PHRASE)].flatMap(({ 0: phrase, index }) =>
        joinKatakana(locate(phrase, index, tokenize(phrase)))
            .filter(part => JAPANESE.test(part.surface))
            .map(toPiece)
    );
}

interface Part extends Span {
    readonly surface: string;
    readonly token: Token;
    /** The last token of a join. */
    readonly last: Token;
}

// Lindera counts in UTF-8 bytes.
function locate(phrase: string, offset: number, tokens: readonly Token[]): Part[] {
    let end = 0;

    return tokens.map(token => {
        const { surface } = token;
        const start = phrase.indexOf(surface, end);

        end = start + surface.length;

        return { surface, start: offset + start, length: surface.length, token, last: token };
    });
}

/**
 * Joins the pieces of a katakana word that UniDic does not know: ゼー and リエ to ゼーリエ. Two known
 * words of three or more characters stay apart, as in ランクアップ.
 */
function joinKatakana(parts: readonly Part[]): Part[] {
    const joined: Part[] = [];

    for (const part of parts) {
        const previous = joined.at(-1);

        if (previous !== undefined && belongTogether(previous, part)) {
            joined[joined.length - 1] = {
                ...previous,
                surface: previous.surface + part.surface,
                length: previous.length + part.length,
                last: part.token
            };
        } else {
            joined.push(part);
        }
    }

    return joined;
}

function belongTogether(left: Part, right: Part): boolean {
    const isPlain = ({ surface, token }: Part) =>
        KATAKANA.test(surface) && token.details[0] !== USER_WORD;

    return (
        isPlain(left) &&
        isPlain(right) &&
        (isJoined(left) || isPart(left.last) || isPart(right.token))
    );
}

const isPart = ({ surface, isUnknown }: Token) => isUnknown || surface.length <= 2;

const isJoined = ({ token, last }: Part) => token !== last;

function toPiece(part: Part): Piece {
    const { start, length, token } = part;
    const { details } = token;
    // The places of the fields in scripts/tokenizer/metadata.json, after the four that Lindera reads.
    const detail = (index: number) => {
        const value = details[index] ?? '*';

        return value === '*' ? '' : value;
    };

    if (token.isUnknown || isJoined(part)) {
        return { kind: 'unrecognized', start, length, joined: isJoined(part) };
    }
    if (details[0] === USER_WORD) {
        return { kind: 'userWord', start, length };
    }

    return {
        kind: 'lexeme',
        start,
        length,
        lexeme: detail(7),
        lexemeReading: detail(6),
        spelling: detail(10),
        spellingReading: detail(21),
        reading: detail(20),
        partOfSpeech: [0, 1, 2, 3].map(detail).filter(level => level !== ''),
        conjugationType: detail(4),
        conjugationForm: detail(5)
    };
}
