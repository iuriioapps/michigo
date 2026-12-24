/** One word of a text in one Spelling, or one text that nothing knows. */
export type SourceWord =
    | {
          readonly kind: 'lexeme';
          /** With `lexemeReading`, the key of the word. */
          readonly lexeme: string;
          readonly lexemeReading: string;
          readonly spelling: string;
          readonly spellingReading: string;
          /** The levels of UniDic, joined: 名詞-普通名詞-一般. */
          readonly partOfSpeech: string;
      }
    /** A Compound or a promoted piece, which its text finds. */
    | { readonly kind: 'userWord'; readonly text: string }
    /** `joined` means that the katakana join made it, which mostly finds names. */
    | { readonly kind: 'unrecognized'; readonly text: string; readonly joined: boolean };
