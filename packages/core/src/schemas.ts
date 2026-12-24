import { z } from 'zod';

/**
 * Pure schemas: this module must never import from `node:*`.
 *
 * It is the `@michigo/core/schemas` entry point precisely so the Electron
 * renderer can import these types without dragging Node built-ins into the
 * browser bundle. Anything needing Node APIs belongs in the `.` entry instead.
 */

export const ModuleStatusSchema = z.enum(['scaffold', 'ready']);
export type ModuleStatus = z.infer<typeof ModuleStatusSchema>;

/** Self-description that every `@michigo/*` domain package exports. */
export const ModuleInfoSchema = z.object({
    name: z.string().min(1),
    version: z.string().min(1),
    status: ModuleStatusSchema
});
export type ModuleInfo = z.infer<typeof ModuleInfoSchema>;

/** What the start-up check found before the app can open. */
export const StartupStateSchema = z.discriminatedUnion('state', [
    z.object({ state: z.literal('opening') }),
    /** The saved data is moving to this version's schema. */
    z.object({ state: z.literal('migrating'), percent: z.number().min(0).max(100) }),
    z.object({ state: z.literal('ready') }),
    /** `code` is a Michigo error code, such as `storage.inUse`. */
    z.object({ state: z.literal('failed'), code: z.string() })
]);
export type StartupState = z.infer<typeof StartupStateSchema>;

const TokenizerProgressSchema = z.object({
    /** An older build is installed: a new version of Michigo needs another one. */
    update: z.boolean(),
    doneBytes: z.int().nonnegative(),
    totalBytes: z.int().positive()
});

/** The Tokenizer dictionary, without which Michigo cannot read text. */
export const TokenizerStateSchema = z.discriminatedUnion('state', [
    z.object({ state: z.literal('checking') }),
    TokenizerProgressSchema.extend({
        state: z.literal('downloading'),
        /** Missing until the speed is known. */
        secondsLeft: z.int().nonnegative().optional()
    }),
    /** The whole file is here and unpacks, and the bytes are those of its content. */
    TokenizerProgressSchema.extend({ state: z.literal('installing') }),
    z.object({ state: z.literal('ready') }),
    /** `code` is a Michigo error code, such as `download.noConnection`. */
    TokenizerProgressSchema.extend({
        state: z.literal('failed'),
        code: z.string(),
        /** With `download.noSpace` only. */
        disk: z
            .object({ neededBytes: z.int().nonnegative(), freeBytes: z.int().nonnegative() })
            .optional()
    })
]);
export type TokenizerState = z.infer<typeof TokenizerStateSchema>;

export const ThemeSchema = z.enum(['light', 'dark', 'system']);
export type Theme = z.infer<typeof ThemeSchema>;

/** What the desktop UI renders. */
export const RuntimeInfoSchema = z.object({
    app: z.string().min(1),
    version: z.string().min(1),
    node: z.string().min(1),
    platform: z.string().min(1),
    /** Present only when running inside Electron. */
    electron: z.string().min(1).optional(),
    modules: z.array(ModuleInfoSchema)
});
export type RuntimeInfo = z.infer<typeof RuntimeInfoSchema>;

/**
 * A project: one set of texts the user wants to understand.
 *
 * `id` and `createdAt` are the main process's to assign, which is why creating
 * one takes a separate, narrower input type rather than a partial `Project`.
 * `createdAt` is an instant in epoch milliseconds, the form every instant takes
 * across IPC and in storage.
 */
/** Shared with the renderer's input, so the field cannot accept more than main does. */
export const PROJECT_NAME_MAX_LENGTH = 200;

export const ProjectSchema = z.object({
    id: z.uuid(),
    name: z.string().min(1).max(PROJECT_NAME_MAX_LENGTH),
    createdAt: z.int().nonnegative()
});
export type Project = z.infer<typeof ProjectSchema>;

/** The only shape the renderer is allowed to send on `projects.create`. */
export const CreateProjectInputSchema = z.object({
    name: z.string().trim().min(1).max(PROJECT_NAME_MAX_LENGTH)
});
export type CreateProjectInput = z.infer<typeof CreateProjectInputSchema>;

export const RenameProjectInputSchema = CreateProjectInputSchema.extend({
    id: ProjectSchema.shape.id
});
export type RenameProjectInput = z.infer<typeof RenameProjectInputSchema>;

export const DeleteProjectInputSchema = ProjectSchema.pick({ id: true }).extend({
    /** Also deletes the words that only this Project has and that the learner never touched. */
    untouchedWords: z.boolean().optional()
});
export type DeleteProjectInput = z.infer<typeof DeleteProjectInputSchema>;

/** What a Source was read as. A new format is one more of these. */
export const SourceFormatSchema = z.enum(['text', 'srt', 'vtt', 'ass', 'lrc']);
export type SourceFormat = z.infer<typeof SourceFormatSchema>;

export const SOURCE_TITLE_MAX_LENGTH = 200;

export const SourceSchema = z.object({
    id: z.uuid(),
    projectId: ProjectSchema.shape.id,
    /** Missing for an Ungrouped one. */
    groupId: z.uuid().optional(),
    title: z.string().min(1).max(SOURCE_TITLE_MAX_LENGTH),
    format: SourceFormatSchema,
    /** Missing for pasted text. */
    fileName: z.string().optional(),
    createdAt: z.int().nonnegative()
});
export type Source = z.infer<typeof SourceSchema>;

/** Several novels. Reading and saving more would hold up every other Source for too long. */
export const SOURCE_TEXT_MAX_LENGTH = 500_000;

/** Has a character to see, so the link of a Source always has a name. */
const VISIBLE = /[^\p{C}\p{M}\p{Z}]/u;

export const CreateSourceInputSchema = SourceSchema.pick({ projectId: true }).extend({
    title: z.string().trim().regex(VISIBLE).max(SOURCE_TITLE_MAX_LENGTH),
    text: z.string().max(SOURCE_TEXT_MAX_LENGTH)
});

/** A named part of a Project, such as a season. It holds Sources and no other group. */
export const SourceGroupSchema = z.object({
    id: z.uuid(),
    name: z.string().min(1).max(SOURCE_TITLE_MAX_LENGTH),
    collapsed: z.boolean()
});
export type SourceGroup = z.infer<typeof SourceGroupSchema>;

export const CreateGroupInputSchema = z.object({
    projectId: ProjectSchema.shape.id,
    name: CreateSourceInputSchema.shape.title
});
export type CreateGroupInput = z.infer<typeof CreateGroupInputSchema>;

/** A place in a list the learner arranges. One after the end is the end. */
const indexSchema = z.int().nonnegative();

export const MoveGroupInputSchema = SourceGroupSchema.pick({ id: true }).extend({
    /** Among the other groups. */
    index: indexSchema
});
export type MoveGroupInput = z.infer<typeof MoveGroupInputSchema>;

export const RenameSourceInputSchema = SourceSchema.pick({ id: true }).extend({
    title: CreateSourceInputSchema.shape.title
});
export type RenameSourceInput = z.infer<typeof RenameSourceInputSchema>;

export const MoveSourceInputSchema = SourceSchema.pick({ id: true }).extend({
    /** `null` is Ungrouped. */
    groupId: SourceGroupSchema.shape.id.nullable(),
    /** Among the other Sources there. */
    index: indexSchema
});
export type MoveSourceInput = z.infer<typeof MoveSourceInputSchema>;

export const DeleteSourceInputSchema = SourceSchema.pick({ id: true }).extend({
    /** Also deletes the words that only this Source has and that the learner never touched. */
    untouchedWords: z.boolean().optional()
});
export type DeleteSourceInput = z.infer<typeof DeleteSourceInputSchema>;

/** Whether a title leaves something to see. */
export const isTitle = (text: string): boolean =>
    CreateSourceInputSchema.shape.title.safeParse(text).success;

/** The path is only a claim of the page, so main checks what is there. */
export const AddSourceFileInputSchema = SourceSchema.pick({
    projectId: true,
    groupId: true
}).extend({
    path: z.string().min(1).max(4096)
});

/** A Project or one Source, with the id by which the page can stop the refresh. */
export const RefreshInputSchema = z.union([
    z.object({ projectId: ProjectSchema.shape.id, run: z.uuid() }),
    z.object({ id: SourceSchema.shape.id, run: z.uuid() })
]);

/** A Source of a Project that was read again, or the start, which names none. */
export const RefreshStepSchema = z.object({
    id: SourceSchema.shape.id.optional(),
    done: z.int().nonnegative(),
    total: z.int().nonnegative(),
    /** Why it stays as it was. */
    code: z.string().optional()
});
export type RefreshStep = z.infer<typeof RefreshStepSchema>;

/** What the chosen files, folders and zips become, before the learner confirms it. */
export const BatchPlanSchema = z.object({
    /** In the order of the import. */
    files: z.array(
        z.object({
            /** The same as long as the learner's selection is. */
            id: z.string(),
            /** Its folders and its name, with `/` between them. */
            path: z.string(),
            title: SourceSchema.shape.title,
            /** The name of its group, for an import at the Project level. */
            group: z.string().optional(),
            format: SourceFormatSchema,
            /** In bytes. */
            size: z.int().nonnegative(),
            /** SHA-256 of its bytes. */
            hash: z.string()
        })
    ),
    skipped: z.array(
        z.object({
            path: z.string(),
            reason: z.enum(['format', 'noJapanese', 'unreadable', 'tooLong', 'encrypted', 'link'])
        })
    ),
    /** The limit that the selection is over. Then nothing can be imported. */
    refused: z
        .discriminatedUnion('kind', [
            z.object({ kind: z.enum(['tooMany', 'tooLarge']) }),
            z.object({ kind: z.enum(['fileTooLarge', 'unsafe']), file: z.string() })
        ])
        .optional()
});
export type BatchPlan = z.infer<typeof BatchPlanSchema>;

/** The most files of one import. */
export const BATCH_MAX_FILES = 2000;

export const PlanImportInputSchema = z.object({
    projectId: ProjectSchema.shape.id,
    /**
     * What the learner chose: files, folders and zips. Only a claim of the page, like each path. More
     * than an import takes, because the plan leaves files out and names its limit.
     */
    paths: z.array(AddSourceFileInputSchema.shape.path).min(1).max(10_000)
});

export const PlanImportStepSchema = z.discriminatedUnion('kind', [
    z.object({
        kind: z.literal('progress'),
        done: z.int().nonnegative(),
        total: z.int().nonnegative()
    }),
    z.object({
        kind: z.literal('plan'),
        plan: BatchPlanSchema,
        /** The hashes of the files that the Project already holds. */
        imported: z.array(z.string())
    })
]);

export type PlanImportStep = z.infer<typeof PlanImportStepSchema>;

export const RunImportInputSchema = PlanImportInputSchema.extend({
    /** Names the run, so that the page can cancel it. */
    id: z.uuid(),
    /** Takes every file. Without it, each file goes to the group that the plan names. */
    groupId: SourceGroupSchema.shape.id.optional(),
    files: z
        .array(BatchPlanSchema.shape.files.element.pick({ id: true, hash: true }))
        .min(1)
        .max(BATCH_MAX_FILES)
});

/** One file of a run that is done, with the code of its failure. */
export const ImportStepSchema = z.object({ id: z.string(), code: z.string().optional() });
export type ImportStep = z.infer<typeof ImportStepSchema>;

/**
 * A Sentence of a Source: its text, and four numbers for each word in it: offset, length, word id and
 * Spelling id. An Unrecognized piece has 0 for both ids. The
 * text ends with a line break where its Line has one.
 */
export type SourceSentence = readonly [text: string, words: readonly number[]];
/** The Sentences of one Line. */
export type SourceLine = readonly SourceSentence[];

export const SourceTextSchema = z.object({
    source: SourceSchema,
    /**
     * `SourceLine[]` as JSON, which `parseLines` reads. Main only hands it on: walking the words of the
     * longest text would block it for 140 ms, and one string takes 14 ms.
     */
    lines: z.string()
});
export type SourceText = z.infer<typeof SourceTextSchema>;

export function parseLines({ lines }: Pick<SourceText, 'lines'>): readonly SourceLine[] {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the storage worker writes it.
    return JSON.parse(lines) as SourceLine[];
}

export const WordIdSchema = z.int().positive();

export const PartOfSpeechSchema = z.enum([
    'noun',
    'name',
    'pronoun',
    'verb',
    'adjective',
    'naAdjective',
    'prenominal',
    'adverb',
    'conjunction',
    'interjection',
    'particle',
    'auxiliary',
    'affix',
    'other'
]);
export type PartOfSpeech = z.infer<typeof PartOfSpeechSchema>;

/** A word of the Word Bank. */
export const WordSchema = z.object({
    id: WordIdSchema,
    known: z.boolean(),
    /** Whether the learner made it a word: from several words, or from an Unrecognized piece. */
    kind: z.enum(['word', 'compound', 'promoted']),
    /** Each way that Michigo has seen the word written, in its dictionary form, the first one first. */
    spellings: z.array(z.object({ id: z.int().positive(), text: z.string(), reading: z.string() })),
    partsOfSpeech: z.array(PartOfSpeechSchema),
    /** Whether the learner corrected the Part of speech of the tokenizer. */
    partsOfSpeechChanged: z.boolean(),
    /** From the Personal Dictionary, empty while the learner wrote none. */
    translation: z.string(),
    note: z.string()
});
export type Word = z.infer<typeof WordSchema>;

/** Unicode counts 〆 as a symbol, and Japanese uses it as a kanji. */
export const JAPANESE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}〆]/u;

/** Longer than any name or phrase in a normal text. */
export const MAKE_WORD_MAX_LENGTH = 200;

/** A text that the learner makes one word: a run of words, or an Unrecognized piece. */
export const MakeWordInputSchema = z.object({
    kind: z.enum(['compound', 'promoted']),
    /** The tokenizer looks for it between two spaces, so one with a space would never be found. */
    text: z.string().trim().max(MAKE_WORD_MAX_LENGTH).regex(JAPANESE).regex(/^\S*$/u),
    reading: z.string().trim().max(MAKE_WORD_MAX_LENGTH)
});
export type MakeWordInput = z.infer<typeof MakeWordInputSchema>;

export const TRANSLATION_MAX_LENGTH = 500;
export const NOTE_MAX_LENGTH = 5000;

/** What the learner changes of a word. The rest stays. */
export const EditWordInputSchema = z.object({
    id: WordIdSchema,
    translation: z.string().trim().max(TRANSLATION_MAX_LENGTH).optional(),
    note: z.string().trim().max(NOTE_MAX_LENGTH).optional(),
    /** Only of a word that the learner made. */
    reading: MakeWordInputSchema.shape.reading.optional(),
    /** Null goes back to the value of the tokenizer. */
    partsOfSpeech: z
        .array(PartOfSpeechSchema)
        .max(PartOfSpeechSchema.options.length)
        .nullable()
        .optional()
});
export type EditWordInput = z.infer<typeof EditWordInputSchema>;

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

/** A text that Michigo splits into its words, so that the learner can add some of them. */
export const SplitTextInputSchema = z.object({
    text: z.string().trim().min(1).max(MAKE_WORD_MAX_LENGTH)
});
export type SplitTextInput = z.infer<typeof SplitTextInputSchema>;

/** A word that Michigo found in a text, in its dictionary form. Each one once. */
export const TextPartSchema = z.object({
    /** `userWord` is a Compound or a promoted word. */
    kind: z.enum(['word', 'userWord', 'unrecognized']),
    text: z.string().min(1),
    /** Empty when nothing gives one. */
    reading: z.string(),
    partOfSpeech: PartOfSpeechSchema.optional()
});
export type TextPart = z.infer<typeof TextPartSchema>;

/** The parts of a text that go into the Word Bank, by their place in what the split gave. */
export const AddWordsInputSchema = SplitTextInputSchema.extend({
    parts: z.array(z.int().nonnegative()).min(1).max(MAKE_WORD_MAX_LENGTH)
});
export type AddWordsInput = z.infer<typeof AddWordsInputSchema>;

/** One transaction. An action over more words is `WordActionSchema`. */
export const SetKnownInputSchema = z.object({
    ids: z.array(WordIdSchema).min(1).max(50),
    known: z.boolean()
});

const PercentSchema = z.number().min(0).max(100);
const CoverageTargetSchema = z.int().min(1).max(100);

/** How much of a Source or a Project the learner knows. */
export const CoverageSchema = z.object({
    /** The share of the occurrences whose word is Known. An Unrecognized piece counts as unknown. */
    percent: PercentSchema,
    /** Different words, with each Unrecognized piece as one more. */
    words: z.int().nonnegative(),
    knownWords: z.int().nonnegative(),
    /** Different Unrecognized pieces, which are among the unknown words. */
    unrecognized: z.int().nonnegative(),
    /** How many unknown words, the most frequent first, reach the target. */
    gapWords: z.int().nonnegative(),
    target: CoverageTargetSchema,
    targetSetOn: z.enum(['global', 'project'])
});
export type Coverage = z.infer<typeof CoverageSchema>;

/** Pooled counts all Sources as one text, and average takes the mean of their percents. */
const CountingSchema = z.enum(['pooled', 'average']);

export const ProjectCoverageSchema = CoverageSchema.extend({
    sources: z.int().nonnegative(),
    counting: CountingSchema
});
export type ProjectCoverage = z.infer<typeof ProjectCoverageSchema>;

/** The Coverage of one Source in the list of its Project. */
export const SourceCoverageSchema = CoverageSchema.extend({ id: SourceSchema.shape.id });
export type SourceCoverage = z.infer<typeof SourceCoverageSchema>;

export const CoverageOptionsSchema = z.object({
    projectId: ProjectSchema.shape.id,
    counting: CountingSchema.optional(),
    /** `null` goes back to the target of the settings. */
    target: CoverageTargetSchema.nullable().optional()
});
export type CoverageOptions = z.infer<typeof CoverageOptionsSchema>;

/** Where a list of words looks. */
export const WordScopeSchema = z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.enum(['project', 'group', 'source']), id: z.uuid() }),
    /** Every word that Michigo has recorded. No Gap words, and no Unrecognized pieces. */
    z.strictObject({ kind: z.literal('wordBank') })
]);
export type WordScope = z.infer<typeof WordScopeSchema>;

const KnownFilterSchema = z.enum(['unknown', 'gap', 'known', 'all']);

export const WordKindSchema = z.enum(['word', 'compound', 'unrecognized']);
export type WordKind = z.infer<typeof WordKindSchema>;

/** The longest text to search words for. */
export const WORD_SEARCH_MAX_LENGTH = 200;

/** Which words a view lists. A filter with several values takes the words that have one of them. */
export const WordViewSchema = z.object({
    scope: WordScopeSchema,
    known: KnownFilterSchema,
    /** A part of a Spelling, a reading, a translation or an Unrecognized piece. Gap words stay the same words, whatever it is. */
    search: z.string().max(WORD_SEARCH_MAX_LENGTH).optional(),
    partOfSpeech: z
        .array(PartOfSpeechSchema)
        .min(1)
        .max(PartOfSpeechSchema.options.length)
        .optional(),
    kind: z.array(WordKindSchema).min(1).max(WordKindSchema.options.length).optional()
});
export type WordView = z.infer<typeof WordViewSchema>;

/** How many words the Word Bank has. */
export const WordBankCountSchema = z.object({
    words: z.int().nonnegative(),
    known: z.int().nonnegative()
});
export type WordBankCount = z.infer<typeof WordBankCountSchema>;

/** The values of one filter that the words of a view have, each with the number of its words. */
export const FilterValuesSchema = z.object({
    partOfSpeech: z.array(z.object({ value: PartOfSpeechSchema, count: z.int().positive() })),
    kind: z.array(z.object({ value: WordKindSchema, count: z.int().positive() }))
});
export type FilterValues = z.infer<typeof FilterValuesSchema>;

/** The most words of one action. The main thread checks them in less than 50 ms. */
const ACTION_MAX_WORDS = 200_000;
const WordActionKindSchema = z.enum(['known', 'unknown', 'delete']);

/**
 * Rows that the learner selected in a view, for an action on them. A row that has left the view is not
 * selected any more. `known` and `unknown` mark the words.
 */
export const WordSelectionSchema = z.object({
    kind: WordActionKindSchema,
    view: WordViewSchema,
    /** Some rows, or all but some, also those that the page never read. */
    words: z.union([
        z.strictObject({ ids: z.array(WordIdSchema).max(ACTION_MAX_WORDS) }),
        z.strictObject({ except: z.array(WordIdSchema).max(ACTION_MAX_WORDS) })
    ])
});
export type WordSelection = z.infer<typeof WordSelectionSchema>;

/** The words that the learner agreed to. `run` names the action, so that the page can cancel it. */
export const WordActionSchema = z.object({
    kind: WordActionKindSchema,
    ids: z.array(WordIdSchema).min(1).max(ACTION_MAX_WORDS),
    run: z.uuid()
});
export type WordAction = z.infer<typeof WordActionSchema>;

/** How far an action is: in words, and for a delete in the Sources that are counted again. */
export const WordActionStepSchema = z.object({
    done: z.int().nonnegative(),
    total: z.int().nonnegative()
});
export type WordActionStep = z.infer<typeof WordActionStepSchema>;

/** The most rows of one window. */
export const WORD_PAGE_MAX_ROWS = 200;

/** A window of the words of a Scope. */
export const WordQuerySchema = WordViewSchema.extend({
    /** Words that are equal in it go by Occurrences, and then by their first appearance. */
    sort: z.object({
        by: z.enum(['word', 'reading', 'occurrences', 'sources', 'known']),
        desc: z.boolean()
    }),
    offset: z.int().nonnegative(),
    limit: z.int().min(1).max(WORD_PAGE_MAX_ROWS)
});
export type WordQuery = z.infer<typeof WordQuerySchema>;

/** The words of a view for a file: all of them, in its order. */
export const WordExportSchema = WordQuerySchema.omit({ offset: true, limit: true });
export type WordExport = z.infer<typeof WordExportSchema>;

export const WordRowSchema = z.object({
    /** Missing for an Unrecognized piece. */
    wordId: WordIdSchema.optional(),
    /** The Spelling that is most frequent in all Sources, or the piece. */
    text: z.string(),
    reading: z.string().optional(),
    occurrences: z.int().nonnegative(),
    /** How many Sources of the Scope have it. */
    sources: z.int().nonnegative(),
    known: z.boolean()
});
export type WordRow = z.infer<typeof WordRowSchema>;

export const WordPageSchema = z.object({
    rows: z.array(WordRowSchema),
    /** Of all windows. */
    total: z.int().nonnegative(),
    unrecognized: z.int().nonnegative()
});
export type WordPage = z.infer<typeof WordPageSchema>;

/**
 * Text for the learner. The cap keeps a foreign Manifest from filling a screen. A character that turns
 * the text direction could make one name look like another, so it is left out.
 */
const ManifestTextSchema = z
    .string()
    .overwrite(text => text.replaceAll(/\p{Bidi_Control}/gu, ''))
    .trim()
    .min(1)
    .max(2000);

/** One download that the Manifest offers. */
export const ManifestEntrySchema = z
    .object({
        /** Stable across versions. It names files on disk and stands in log lines, so it is plain ASCII. */
        id: z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/),
        kind: z.enum(['tokenizer', 'dictionary', 'pitch', 'frequency', 'jlpt']),
        /** The format of the file, which names the reader that takes it. */
        schema: z.enum(['lindera-tar-zst', 'yomitan-zip', 'michigo-pitch-tsv', 'michigo-jlpt-csv']),
        title: ManifestTextSchema.max(200),
        version: ManifestTextSchema.max(100),
        /** Tried in this order. */
        urls: z
            .array(z.url({ protocol: /^https$/ }))
            .min(1)
            .max(10),
        /** Bytes, at most 4 GB. An entry of a live publisher has neither a size nor a hash. */
        size: z
            .int()
            .positive()
            .max(4 * 1024 ** 3)
            .optional(),
        sha256: z
            .string()
            .regex(/^[0-9a-f]{64}$/)
            .optional(),
        license: ManifestTextSchema,
        credit: ManifestTextSchema
    })
    .refine(entry => (entry.size === undefined) === (entry.sha256 === undefined), {
        error: 'size and sha256 go together',
        path: ['sha256']
    })
    .refine(entry => entry.kind !== 'tokenizer' || entry.sha256 !== undefined, {
        error: 'the Tokenizer dictionary is always pinned',
        path: ['sha256']
    });
export type ManifestEntry = z.infer<typeof ManifestEntrySchema>;

/** The version this Michigo reads. A higher one asks the learner to update Michigo. */
export const MANIFEST_SCHEMA_VERSION = 1;

/** The list of the downloads that Michigo offers. */
export const ManifestSchema = z.object({
    schemaVersion: z.literal(MANIFEST_SCHEMA_VERSION),
    entries: z
        .array(ManifestEntrySchema)
        .max(200)
        .refine(entries => new Set(entries.map(entry => entry.id)).size === entries.length, {
            error: 'two entries share an id'
        })
});
export type Manifest = z.infer<typeof ManifestSchema>;

const { id, kind, title, size, license, credit } = ManifestEntrySchema.shape;

/** The Reference data that the Manifest offers, as the learner sees it. */
export const ManifestInfoSchema = z.object({
    url: z.string(),
    /** Whether it is Michigo's own Manifest. */
    own: z.boolean(),
    /** Why the copy that came with the app is in use. */
    problem: z.enum(['manifest.unreachable', 'manifest.invalid', 'manifest.newer']).optional(),
    items: z.array(
        z.object({ id, title, size, license, credit, kind: kind.exclude(['tokenizer']) })
    )
});
export type ManifestInfo = z.infer<typeof ManifestInfoSchema>;

/** The settings that hold for the whole app. */
export const SettingsSchema = z.object({
    theme: ThemeSchema,
    /** The Manifest that the learner chose, or null for Michigo's own. */
    manifestUrl: z
        .url({ protocol: /^https$/ })
        .max(2000)
        // It would be on the screen as plain text, and `fetch` refuses such an address.
        .refine(url => {
            // Zod asks this for a text that is no address too.
            const parsed = URL.parse(url);

            return parsed?.username === '' && parsed.password === '';
        })
        .nullable(),
    /** Ids of the Reference data that the learner does not want. A new item is wanted. */
    skippedReferenceData: z.array(id).max(200),
    /** In percent. A Project can set its own. */
    coverageTarget: CoverageTargetSchema,
    /** The first steps on the Projects page, until the learner dismisses them. */
    showGetStarted: z.boolean()
});
export type Settings = z.infer<typeof SettingsSchema>;

/** What a new install starts with. */
export const DEFAULT_SETTINGS: Settings = {
    theme: 'system',
    manifestUrl: null,
    skippedReferenceData: [],
    coverageTarget: 95,
    showGetStarted: true
};
