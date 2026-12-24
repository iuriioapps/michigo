import type { SourceLine, SourceSentence, Word } from '@michigo/core/schemas';

import type { ReaderBlock, ReaderToken } from '@/components/patterns/reader-text';

export interface StoredToken extends ReaderToken {
    spellingId?: number;
}

interface StoredSentence {
    id: string;
    tokens: StoredToken[];
}

export interface StoredBlock {
    id: string;
    sentences: StoredSentence[];
}

// The Reader lays out and draws a whole block at once, and a text without line breaks is one Line.
// 40,000 words in one block take 9 s.
const BLOCK_TOKENS = 500;

/**
 * The blocks of a stored text, with nothing marked unknown yet. A Line is one block, or several when
 * it is long: the next one starts at a Sentence, and inside a Sentence only when that is longer still.
 */
export const blocksOf = (lines: readonly SourceLine[]): StoredBlock[] =>
    lines.flatMap((line, at) => {
        const blocks: StoredSentence[][] = [];
        let size = BLOCK_TOKENS;

        for (const [index, sentence] of line.entries()) {
            const tokens = tokensOf(sentence);

            for (let from = 0; from < tokens.length; from += BLOCK_TOKENS) {
                const piece = tokens.slice(from, from + BLOCK_TOKENS);

                if (size + piece.length > BLOCK_TOKENS) {
                    blocks.push([]);
                    size = 0;
                }
                blocks.at(-1)?.push({ id: [at, index, from].join('-'), tokens: piece });
                size += piece.length;
            }
        }

        return blocks.map((sentences, part) => ({ id: `line-${at}-${part}`, sentences }));
    });

/** The words of a Sentence and the text between them. */
function tokensOf([text, words]: SourceSentence): StoredToken[] {
    const tokens: StoredToken[] = [];
    let end = 0;
    const plainUntil = (offset: number) => {
        if (offset > end) {
            tokens.push({ text: text.slice(end, offset), wordId: null });
        }
    };

    for (let at = 0; at < words.length; at += 4) {
        const [offset = 0, length = 0, id = 0, spellingId = 0] = words.slice(at, at + 4);
        const piece = text.slice(offset, offset + length);

        plainUntil(offset);
        if (id !== 0) {
            tokens.push({ text: piece, wordId: String(id), spellingId });
        } else if (spellingId === 0) {
            // An Unrecognized piece has no id, so its text stands for it.
            tokens.push({ text: piece, wordId: `piece-${piece}`, unrecognized: true });
        } else {
            // Its word is deleted, so there is nothing to open.
            tokens.push({ text: piece, wordId: null });
        }
        end = offset + length;
    }
    plainUntil(text.length);

    return tokens;
}

/** Marks each word that is not in `known`. A block that stays the same is the same object. */
export function markKnown(
    blocks: readonly ReaderBlock[],
    known: readonly number[] | undefined
): ReaderBlock[] {
    const ids = new Set(known?.map(String));
    // Nothing is marked while the Known words are not read, or every word would flash.
    const unknown = ({ wordId, unrecognized }: ReaderToken) =>
        known !== undefined && wordId !== null && !unrecognized && !ids.has(wordId);
    const changed = (token: ReaderToken) => (token.unknown ?? false) !== unknown(token);

    return blocks.map(block =>
        block.sentences.some(({ tokens }) => tokens.some(changed))
            ? {
                  ...block,
                  sentences: block.sentences.map(sentence => ({
                      ...sentence,
                      tokens: sentence.tokens.map(token =>
                          changed(token) ? { ...token, unknown: unknown(token) } : token
                      )
                  }))
              }
            : block
    );
}

/** The reading as a dictionary prints it: UniDic has every reading in katakana. */
export const kanaOf = ({
    text,
    reading
}: Pick<Word['spellings'][number], 'text' | 'reading'>): string =>
    /[ァ-ヶ]/u.test(text)
        ? reading
        : reading.replaceAll(/[ァ-ヶ]/gu, kana =>
              String.fromCodePoint(kana.codePointAt(0)! - 0x60)
          );
