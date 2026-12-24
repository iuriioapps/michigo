/** One build of the Tokenizer dictionary. */
export interface TokenizerBuild {
    /** The folder of the dictionary, and the start of its archive's name. */
    readonly name: string;
    /** The version of Lindera that built it. */
    readonly lindera: string;
    /** The hash of every detail of the tokens of `SAMPLE_TEXT`. */
    readonly tokenHash: string;
}

/** Holds a current spoken form and a name, which an older UniDic does not know. */
export const SAMPLE_TEXT = 'やべぇ、フリーレンが2人で古い本を読んでた。';

/** The only build that Michigo reads. Another one gives other words, so a change is a migration. */
export const TOKENIZER_BUILD: TokenizerBuild = {
    name: 'unidic-2025.12-lindera-7.4.2',
    lindera: '7.4.2',
    tokenHash: 'd7f32f47ec6075efca6ca9e96032fa6cc5965b5a7b9d0ec3458bb2ec52d1020d'
};
