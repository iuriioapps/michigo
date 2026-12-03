const japanese = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u;

/**
 * The `lang` for text the learner typed, such as a Project name, which may be
 * Japanese or not. Screen readers then pick the voice, and Chromium the
 * Japanese glyph shapes. Han alone could be Chinese, but Michigo is for Japanese.
 */
export function textLang(text: string): 'ja' | undefined {
    return japanese.test(text) ? 'ja' : undefined;
}
