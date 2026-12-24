import type {
    CreateGroupInput,
    DeleteSourceInput,
    MoveGroupInput,
    MoveSourceInput,
    RenameSourceInput,
    Source,
    SourceGroup,
    SourceText
} from '@michigo/core/schemas';

import type { ReadSource, SourceInput } from './text/read';

/** One word of a Source in one Spelling, or one text that nothing knows. */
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

/** The words of a Source. Numbers, because a novel has some 500,000 occurrences to copy between threads. */
export interface SourceWords {
    /** Each one once. */
    readonly words: readonly SourceWord[];
    /**
     * Four numbers for each occurrence: the Sentence, counted over the whole Source, the offset and
     * the length in it, and the place of the word in `words`.
     */
    readonly occurrences: Int32Array;
}

/** A Source as it was read, with its words. */
export interface SourceReading extends ReadSource, SourceWords {
    /** The revision of the user dictionary that found the words. */
    readonly userWordsRevision: number;
}

/** A Source that has been read and is not saved yet. */
export interface NewSource extends SourceReading {
    readonly projectId: string;
    /** Missing for an Ungrouped one. */
    readonly groupId?: string | undefined;
    readonly title: string;
    readonly input: SourceInput;
}

/** Keeps the Sources with their text. `@michigo/storage` implements it. */
export interface SourceStore {
    /** Saves the whole Source or nothing of it. A word that the Word Bank has stays as it is. */
    create(source: NewSource): Promise<Source>;
    /** The Sources of a Project, each group in its own order. A new one comes last. */
    list(projectId: string): Promise<Source[]>;
    /** A Source with its text. Fails with `source.notFound`. */
    read(id: string): Promise<SourceText>;
    /** The hashes among these files whose bytes a Source of the Project already holds. */
    imported(input: {
        readonly projectId: string;
        readonly files: readonly { readonly hash: string; readonly size: number }[];
    }): Promise<string[]>;
    /**
     * The Sources that an older pipeline read, or that hold a text which came into the user dictionary
     * or left it since. Of one Project, or only `id`.
     */
    outdated(
        input: { readonly pipelineVersion: number } & (
            | { readonly projectId: string }
            | { readonly id: string }
        )
    ): Promise<string[]>;
    /** What the learner added. Fails with `source.notFound`. */
    input(id: string): Promise<SourceInput>;
    /** Puts a new reading in place of the old one. A Source that is gone stays gone. */
    readAgain(input: { readonly id: string; readonly reading: SourceReading }): Promise<void>;
    rename(input: RenameSourceInput): Promise<void>;
    /** Puts a Source at `index` among the others of a group, or of Ungrouped for `null`. */
    move(input: MoveSourceInput): Promise<void>;
    /** To the end of its Ungrouped Sources. */
    moveToProject(input: { readonly id: string; readonly projectId: string }): Promise<void>;
    /** Deletes a Source for good. One that is already gone counts as deleted. */
    delete(input: DeleteSourceInput): Promise<void>;
    /** How many words occur in no other Source, are not Known and were never touched. */
    untouchedWords(id: string): Promise<number>;
}

/**
 * Keeps the groups of the Projects. `@michigo/storage` implements it. A change to a group that is
 * already gone changes nothing, and that is no error.
 */
export interface GroupStore {
    /** In the order of the learner. */
    list(projectId: string): Promise<SourceGroup[]>;
    /** A new one comes last. */
    create(input: CreateGroupInput): Promise<SourceGroup>;
    rename(input: { readonly id: string; readonly name: string }): Promise<void>;
    setCollapsed(input: { readonly id: string; readonly collapsed: boolean }): Promise<void>;
    /** Puts a group at `index` among the others. */
    move(input: MoveGroupInput): Promise<void>;
    /** Its Sources go to the end of Ungrouped. */
    delete(id: string): Promise<void>;
}
