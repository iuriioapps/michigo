/**
 * The form of a text in which it is searched and sorted: without the difference of case, of width and of
 * hiragana and katakana. Its length can differ from the text, so a place in it is no place in the text.
 */
export function fold(text: string): string {
    return (
        text
            // The voiced marks that stand alone join the kana before them, and both wave dashes are one.
            .replaceAll('\u309B', '\u3099')
            .replaceAll('\u309C', '\u309A')
            .replaceAll('\u301C', '~')
            .normalize('NFKC')
            .toLowerCase()
            // The hiragana stand 0x60 before their katakana.
            .replaceAll(/[ァ-ヶヽヾ]/gu, kana => String.fromCharCode(kana.charCodeAt(0) - 0x60))
    );
}
