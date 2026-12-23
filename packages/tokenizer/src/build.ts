/** The download of a build. Its hash is in the app, so a Manifest can move the file and never replace it. */
export interface TokenizerArchive {
    /** Bytes, of the archive and of its files. */
    readonly size: number;
    readonly unpackedSize: number;
    readonly sha256: string;
}

/** One build of the Tokenizer dictionary. */
export interface TokenizerBuild {
    /** The folder of the dictionary, and the start of its archive's name. */
    readonly name: string;
    /** The version of Lindera that built it. */
    readonly lindera: string;
    /** The hash of every detail of the tokens of `SAMPLE_TEXT`. */
    readonly tokenHash: string;
    /**
     * shortcut: missing until the build is published, and Michigo then asks for no download. Copy the
     * values from that release, never from a local build.
     */
    readonly archive?: TokenizerArchive;
}

/** Holds a current spoken form and a name, which an older UniDic does not know. */
export const SAMPLE_TEXT = 'やべぇ、フリーレンが2人で古い本を読んでた。';

/** The only build that Michigo reads. Another one gives other words, so a change is a migration. */
export const TOKENIZER_BUILD: TokenizerBuild = {
    name: 'unidic-2025.12-lindera-7.4.2',
    lindera: '7.4.2',
    tokenHash: 'd7f32f47ec6075efca6ca9e96032fa6cc5965b5a7b9d0ec3458bb2ec52d1020d'
};
