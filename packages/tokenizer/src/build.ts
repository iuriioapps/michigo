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
}

/** A build that Michigo can download. */
export interface PublishedBuild extends TokenizerBuild {
    /** The values of the published release, never of a local build, whose archive has another hash. */
    readonly archive: TokenizerArchive;
}

/** Holds a current spoken form and a new word, which an older UniDic cuts. */
export const SAMPLE_TEXT = 'やべぇ、推し活の2人が古い本を読んでた。';

/** The only build that Michigo reads. Another one gives other words, so a change is a migration. */
export const TOKENIZER_BUILD: PublishedBuild = {
    name: 'unidic-2025.12-lindera-7.4.2',
    lindera: '7.4.2',
    tokenHash: 'd7fc8cbd0b2c9a96c8a59043ce19fe62d4a8e6cf71ee4670e7906137b5ba8a7b',
    archive: {
        size: 383_794_730,
        unpackedSize: 1_026_935_659,
        sha256: '367fe418b6fecfb971af955b5a4fab552fd2d63d1e25185bf00f0f1dbb32742e'
    }
};
