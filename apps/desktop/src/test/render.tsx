import {
    type Coverage,
    type CoverageOptions,
    DEFAULT_SETTINGS,
    type ImportStep,
    type ManifestInfo,
    type PlanImportStep,
    type RefreshStep,
    type Project,
    type RuntimeInfo,
    type Settings,
    type Source,
    type SourceGroup,
    type SourceLine,
    type StartupState,
    type TextPart,
    type TokenizerState,
    type Word,
    type WordRow,
    type WordView
} from '@michigo/core/schemas';
import {
    type Client,
    type ClientContext,
    type ClientLink,
    EventPublisher,
    ORPCError
} from '@orpc/client';
import { isContractProcedure } from '@orpc/contract';
import { RouterProvider, createMemoryHistory } from '@tanstack/react-router';
import { render } from '@testing-library/react';

import { contract } from '../../shared/contract';
// Loaded here, as main.tsx does.
import '../i18n';
import { alreadyImported, importPlan } from '../fake/add-source';
import { projects as fixtureProjects } from '../fake/projects';
import { followMainErrors } from '../lib/main-errors';
import { followStartup } from '../lib/startup';
import { type RpcClient, setRpcLink } from '../lib/rpc';
import { createAppRouter, createQueryClient } from '../router';
import { placeGroup, placeSource } from '../routes/-components/arrange';

// Every stored Source reads as this text of two words, whatever was pasted. The learner can make
// の a word, which is word 0 until then.
const linesWith = (piece: number): SourceLine[] => [
    [['魔法使いの旅。', [0, 4, 1, 1, 4, 1, piece, piece, 5, 1, 2, 2]]],
    [['旅の途中。', [0, 1, 2, 2]]]
];

/** An unknown noun, of which the learner wrote nothing. */
const lexicon: Record<string, Omit<TextPart, 'text'>> = {
    魔法使い: { kind: 'word', reading: 'まほうつかい', partOfSpeech: 'noun' },
    旅: { kind: 'word', reading: 'たび', partOfSpeech: 'noun' },
    冒険: { kind: 'word', reading: 'ぼうけん', partOfSpeech: 'noun' },
    が: { kind: 'word', reading: 'が', partOfSpeech: 'particle' }
};

/** In place of the tokenizer. Kana that it does not know is Unrecognized. */
const split = (text: string): TextPart[] =>
    [...text.matchAll(/魔法使い|旅|冒険|が|[\u3040-\u30ff]+/gu)].map(([found]) => ({
        text: found,
        ...(lexicon[found] ?? { kind: 'unrecognized', reading: '' })
    }));

const wordOf = (id: number, text: string, reading: string): Word => ({
    id,
    known: false,
    kind: 'word',
    spellings: [{ id, text, reading }],
    partsOfSpeech: ['noun'],
    partsOfSpeechChanged: false,
    translation: '',
    note: ''
});

/** A value of a filter, or none when no word has it. */
const valueWith = <T,>(value: T, count: number) => (count === 0 ? [] : [{ value, count }]);

// 2026-09-25T00:00:00Z
const createdAt = 1_790_294_400_000;

// In place of the preload.
Object.defineProperty(window, 'michigo', {
    value: { getPathForFile: (file: File) => `/Texts/${file.name}` }
});

/** The data folder the stub reports. */
export const dataPath = '/Users/learner/Library/Application Support/Michigo';

export const runtimeInfo: RuntimeInfo = {
    app: 'Michigo',
    version: '1.0.0',
    node: '24.21.0',
    platform: 'darwin-x64',
    electron: '44.4.5',
    modules: [
        { name: '@michigo/vocab', version: '1.0.0', status: 'scaffold' },
        { name: '@michigo/anki', version: '1.0.0', status: 'scaffold' }
    ]
};

export const manifestInfo: ManifestInfo = {
    url: 'https://raw.githubusercontent.com/iuriioapps/michigo/main/manifest.json',
    own: true,
    items: [
        {
            id: 'jmdict',
            title: 'JMdict (English)',
            kind: 'dictionary',
            size: 15_600_000,
            license: 'CC BY-SA 4.0',
            credit: 'EDRDG'
        },
        {
            id: 'jiten',
            title: 'Jiten global list',
            kind: 'frequency',
            license: 'CC BY-SA 4.0',
            credit: 'Jiten'
        },
        {
            id: 'unidic-pitch',
            title: 'UniDic Pitch dictionary',
            kind: 'pitch',
            size: 3_600_000,
            license: 'BSD 3-clause',
            credit: 'NINJAL'
        }
    ]
};

type Stub<T> = {
    readonly [K in keyof T]: T[K] extends Client<
        infer _Context,
        infer Input,
        infer Output,
        infer _Error
    >
        ? (input: Input, options: { signal?: AbortSignal }) => Promise<Streamed<Output>>
        : Stub<T[K]>;
};

// A stub streams with any async iterator, not only oRPC's own class.
type Streamed<Output> =
    Output extends AsyncIterable<infer Value>
        ? AsyncIterator<Value> & AsyncIterable<Value>
        : Output;

/** Every procedure of the contract as a plain function, so a missing one fails to compile. */
export type ApiStub = Stub<RpcClient>;

/** A stream that sends these values and ends. */
export async function* steps<Step>(...values: readonly Step[]): AsyncGenerator<Step, void> {
    yield* values;
}

/** A stub of `app.startup` that sends these states. */
export function startupStates(...states: readonly StartupState[]): ApiStub['app']['startup'] {
    return async () => steps(...states);
}

/** A stub of `tokenizer.state` that sends these states. */
export function tokenizerStates(
    ...states: readonly TokenizerState[]
): ApiStub['tokenizer']['state'] {
    return async () => steps(...states);
}

/**
 * A stand-in for the main process. The projects namespace starts with the fixture Projects and
 * keeps a real array, so `create` affects the next `list`.
 */
export function createApiStub(overrides: Partial<ApiStub> = {}): ApiStub {
    let settings: Settings = DEFAULT_SETTINGS;
    const projects: Project[] = fixtureProjects.map(({ uuid, name }) => ({
        id: uuid,
        name,
        createdAt
    }));

    let sources: Source[] = [];
    let groups: (SourceGroup & { projectId: string })[] = [];
    const words: Word[] = [wordOf(1, '魔法使い', 'マホウツカイ'), wordOf(2, '旅', 'タビ')];

    const promoted = () => words.find(({ spellings }) => spellings[0]?.text === 'の');

    /** The rows of a view. Each word is a noun, and every unknown word is a Gap word. */
    const wordRows = ({ scope, known, search = '', partOfSpeech, kind }: WordView): WordRow[] =>
        [
            ...words.map(word => ({
                wordId: word.id,
                text: word.spellings[0]?.text ?? '',
                reading: word.spellings[0]?.reading,
                known: word.known
            })),
            ...(promoted() === undefined && scope.kind !== 'wordBank'
                ? [{ text: 'の', known: false }]
                : [])
        ]
            .map(row => ({ wordId: undefined, reading: undefined, ...row }))
            .filter(
                ({ wordId, text, reading, known: isKnown }) =>
                    (known === 'all' || isKnown === (known === 'known')) &&
                    (text.includes(search) || reading?.includes(search) === true) &&
                    (partOfSpeech === undefined ||
                        (wordId !== undefined && partOfSpeech.includes('noun'))) &&
                    (kind === undefined ||
                        kind.includes(wordId === undefined ? 'unrecognized' : 'word'))
            )
            .map(row => ({ ...row, sources: 1, occurrences: 1 }));

    // The text has 魔法使い and の once and 旅 twice, and の is Unrecognized.
    const options = new Map<string, Omit<CoverageOptions, 'projectId'>>();
    const coverageOf = (projectId: string | undefined): Coverage => {
        const own = projectId === undefined ? undefined : options.get(projectId)?.target;
        const [wizard, travel] = words.map(({ known }) => known);
        const knownWords = words.filter(({ known }) => known).length;

        return {
            percent: 25 * ((wizard ? 1 : 0) + (travel ? 2 : 0)),
            words: 3,
            knownWords,
            unrecognized: 1,
            gapWords: 3 - knownWords,
            target: own ?? settings.coverageTarget,
            targetSetOn: typeof own === 'number' ? 'project' : 'global'
        };
    };

    const addSource = (
        named: Pick<Source, 'projectId' | 'groupId' | 'title' | 'fileName'>
    ): Source => {
        const source: Source = {
            id: crypto.randomUUID(),
            format: named.fileName?.endsWith('.srt') ? 'srt' : 'text',
            createdAt,
            ...named
        };

        sources.push(source);

        return source;
    };

    const add = (name: string): Project => {
        const project: Project = {
            id: crypto.randomUUID(),
            name,
            createdAt
        };

        projects.push(project);

        return project;
    };

    return {
        app: {
            info: () => Promise.resolve(runtimeInfo),
            // A stream that never yields: main reports no error unless a test publishes one.
            errors: () =>
                Promise.resolve(new EventPublisher<{ error: string }>().subscribe('error')),
            startup: startupStates({ state: 'ready' }),
            retryStartup: () => Promise.resolve(),
            copyDiagnostics: () => Promise.resolve(),
            quit: () => Promise.resolve()
        },
        folders: {
            data: () => Promise.resolve({ path: dataPath }),
            showData: () => Promise.resolve(),
            showLogs: () => Promise.resolve(),
            choose: () => Promise.resolve({ path: '/Backups/Michigo' })
        },
        sources: {
            list: ({ projectId }) =>
                Promise.resolve(sources.filter(source => source.projectId === projectId)),
            read: ({ id }) => {
                const source = sources.find(candidate => candidate.id === id);

                return source === undefined
                    ? Promise.reject(new ORPCError('source.notFound'))
                    : Promise.resolve({
                          source,
                          lines: JSON.stringify(linesWith(promoted()?.id ?? 0))
                      });
            },
            create: ({ text: _, ...source }) => Promise.resolve(addSource(source)),
            addFile: ({ path, ...place }) => {
                const fileName = path.split('/').at(-1) ?? path;

                return Promise.resolve(
                    addSource({ ...place, title: fileName.replace(/\.\w+$/, ''), fileName })
                );
            },
            rename: ({ id, title }) => {
                sources = sources.map(source => (source.id === id ? { ...source, title } : source));

                return Promise.resolve();
            },
            move: input => {
                sources = placeSource(sources, input);

                return Promise.resolve();
            },
            moveToProject: ({ id, projectId }) => {
                const moved = sources.filter(source => source.id === id);
                sources = [
                    ...sources.filter(source => source.id !== id),
                    ...moved.map(source => ({ ...source, projectId, groupId: undefined }))
                ];

                return Promise.resolve();
            },
            delete: ({ id }) => {
                sources = sources.filter(source => source.id !== id);

                return Promise.resolve();
            },
            refresh: () => Promise.resolve(steps<RefreshStep>()),
            stopRefresh: () => Promise.resolve(),
            untouchedWords: () => Promise.resolve(words.filter(({ known }) => !known).length)
        },
        groups: {
            list: ({ projectId }) =>
                Promise.resolve(groups.filter(group => group.projectId === projectId)),
            create: input => {
                const group = { ...input, id: crypto.randomUUID(), collapsed: false };
                groups = [...groups, group];

                return Promise.resolve(group);
            },
            rename: ({ id, name }) => {
                groups = groups.map(group => (group.id === id ? { ...group, name } : group));

                return Promise.resolve();
            },
            setCollapsed: ({ id, collapsed }) => {
                groups = groups.map(group => (group.id === id ? { ...group, collapsed } : group));

                return Promise.resolve();
            },
            move: input => {
                groups = placeGroup(groups, input);

                return Promise.resolve();
            },
            delete: ({ id }) => {
                groups = groups.filter(group => group.id !== id);
                sources = sources.map(source =>
                    source.groupId === id ? { ...source, groupId: undefined } : source
                );

                return Promise.resolve();
            }
        },
        // Every selection is the batch of the fixture, and every file of it succeeds.
        imports: {
            plan: () =>
                Promise.resolve(
                    steps<PlanImportStep>({
                        kind: 'plan',
                        plan: importPlan,
                        imported: alreadyImported
                    })
                ),
            run: ({ projectId, files }) => {
                for (const { id } of files) {
                    const file = importPlan.files.find(candidate => candidate.id === id);
                    addSource({ projectId, title: file?.title ?? id, fileName: file?.path });
                }

                return Promise.resolve(steps<ImportStep>(...files.map(({ id }) => ({ id }))));
            },
            cancel: () => Promise.resolve()
        },
        coverage: {
            ofProject: ({ id }) => {
                const count = sources.filter(({ projectId }) => projectId === id).length;

                return Promise.resolve({
                    ...(count === 0
                        ? {
                              ...coverageOf(id),
                              percent: 0,
                              words: 0,
                              knownWords: 0,
                              unrecognized: 0,
                              gapWords: 0
                          }
                        : coverageOf(id)),
                    sources: count,
                    counting: options.get(id)?.counting ?? 'pooled'
                });
            },
            ofSource: ({ id }) =>
                Promise.resolve(coverageOf(sources.find(source => source.id === id)?.projectId)),
            ofGroup: ({ id }) =>
                Promise.resolve(coverageOf(groups.find(group => group.id === id)?.projectId)),
            inProject: ({ projectId }) =>
                Promise.resolve(
                    [...sources, ...groups]
                        .filter(counted => counted.projectId === projectId)
                        .map(({ id }) => ({ id, ...coverageOf(projectId) }))
                ),
            setOptions: ({ projectId, ...changes }) => {
                options.set(projectId, { ...options.get(projectId), ...changes });

                return Promise.resolve();
            }
        },
        words: {
            get: ({ id }) => {
                const word = words.find(candidate => candidate.id === id);

                return word === undefined
                    ? Promise.reject(new ORPCError('word.notFound'))
                    : Promise.resolve({ ...word });
            },
            list: ({ offset, limit, ...view }) => {
                const rows = wordRows(view);

                return Promise.resolve({
                    rows: rows.slice(offset, offset + limit),
                    total: rows.length,
                    unrecognized: rows.filter(({ wordId }) => wordId === undefined).length
                });
            },
            count: () =>
                Promise.resolve({
                    words: words.length,
                    known: words.filter(({ known }) => known).length
                }),
            knownIn: () => Promise.resolve(words.filter(word => word.known).map(({ id }) => id)),
            filterValues: view => {
                const nouns = wordRows({ ...view, partOfSpeech: ['noun'] });
                const kinds = wordRows({ ...view, kind: undefined });
                const pieces = kinds.filter(({ wordId }) => wordId === undefined).length;

                return Promise.resolve({
                    partOfSpeech: valueWith('noun' as const, nouns.length),
                    kind: [
                        ...valueWith('word' as const, kinds.length - pieces),
                        ...valueWith('unrecognized' as const, pieces)
                    ]
                });
            },
            export: view => Promise.resolve({ count: wordRows(view).length }),
            preview: ({ kind, view, words: chosen }) =>
                Promise.resolve(
                    wordRows(view).flatMap(({ wordId: id, known }) =>
                        id !== undefined &&
                        (kind === 'delete' || known !== (kind === 'known')) &&
                        ('ids' in chosen ? chosen.ids.includes(id) : !chosen.except.includes(id))
                            ? [id]
                            : []
                    )
                ),
            change: async ({ kind, ids }) =>
                (async function* () {
                    yield { done: 0, total: ids.length };
                    for (const word of words.filter(({ id }) => ids.includes(id))) {
                        if (kind === 'delete') {
                            words.splice(words.indexOf(word), 1);
                        } else {
                            word.known = kind === 'known';
                        }
                    }
                    yield await Promise.resolve({ done: ids.length, total: ids.length });
                })(),
            split: ({ text }) => Promise.resolve(split(text)),
            add: ({ text, parts }) => {
                const found = split(text).filter((_, place) => parts.includes(place));
                const fresh = found.filter(
                    part => !words.some(({ spellings }) => spellings[0]?.text === part.text)
                );

                words.push(
                    ...fresh.map((part, index) =>
                        wordOf(
                            Math.max(0, ...words.map(({ id }) => id)) + index + 1,
                            part.text,
                            part.reading
                        )
                    )
                );

                return Promise.resolve(fresh.length);
            },
            stopChange: () => Promise.resolve(),
            edit: ({ id, partsOfSpeech, reading, ...text }) => {
                const word = words.find(candidate => candidate.id === id);

                if (word === undefined) {
                    return Promise.reject(new ORPCError('word.notFound'));
                }
                Object.assign(
                    word,
                    text,
                    reading === undefined
                        ? {}
                        : { spellings: word.spellings.map(item => ({ ...item, reading })) },
                    partsOfSpeech === undefined
                        ? {}
                        : {
                              partsOfSpeech: partsOfSpeech ?? ['noun'],
                              partsOfSpeechChanged: partsOfSpeech !== null
                          }
                );

                return Promise.resolve();
            },
            make: ({ kind, text, reading }) => {
                const id = words.length + 1;

                words.push({ ...wordOf(id, text, reading), kind, partsOfSpeech: [] });

                return Promise.resolve(id);
            },
            setKnown: ({ ids, known }) => {
                for (const word of words.filter(({ id }) => ids.includes(id))) {
                    word.known = known;
                }

                return Promise.resolve();
            }
        },
        settings: {
            get: () => Promise.resolve(settings),
            set: changes => {
                settings = { ...settings, ...changes };

                return Promise.resolve();
            }
        },
        projects: {
            list: () => Promise.resolve([...projects]),
            create: input => Promise.resolve(add(input.name)),
            rename: ({ id, name }) => {
                projects.splice(
                    0,
                    Infinity,
                    ...projects.map(project => (project.id === id ? { ...project, name } : project))
                );

                return Promise.resolve();
            },
            delete: ({ id }) => {
                projects.splice(0, Infinity, ...projects.filter(project => project.id !== id));

                return Promise.resolve();
            },
            untouchedWords: ({ id }) =>
                Promise.resolve(
                    sources.some(source => source.projectId === id)
                        ? words.filter(({ known }) => !known).length
                        : 0
                )
        },
        log: { write: () => Promise.resolve() },
        manifest: { get: () => Promise.resolve(manifestInfo) },
        tokenizer: {
            state: tokenizerStates({ state: 'ready' }),
            retry: () => Promise.resolve()
        },
        ...overrides
    };
}

function at(root: unknown, path: readonly string[]): unknown {
    let node = root;

    for (const key of path) {
        node = typeof node === 'object' && node !== null ? Reflect.get(node, key) : undefined;
    }

    return node;
}

// Calls the stub function at the procedure's path, in place of the port to main. The input and
// output pass the contract's schemas, as they do in main, so a stub cannot drift from it.
function linkTo(api: ApiStub): ClientLink<ClientContext> {
    return {
        call: async (path, input, options) => {
            const procedure = at(api, path);
            const declared = at(contract, path);

            if (typeof procedure !== 'function' || !isContractProcedure(declared)) {
                throw new Error(`The stub has no ${path.join('.')}`);
            }
            const { inputSchema, outputSchema } = declared['~orpc'];
            let value = input;

            if (inputSchema !== undefined) {
                const parsed = await inputSchema['~standard'].validate(input);

                // Main answers input that fails its schema with BAD_REQUEST.
                if (parsed.issues) {
                    throw new ORPCError('BAD_REQUEST');
                }
                value = parsed.value;
            }
            const output: unknown = await Reflect.apply(procedure, undefined, [
                value,
                { signal: options.signal }
            ]);

            // A stream is checked item by item in main; here it passes as it is.
            if (outputSchema === undefined || isAsyncIterable(output)) {
                return output;
            }
            const result = await outputSchema['~standard'].validate(output);

            if (result.issues) {
                throw new Error(
                    `The stub's output for ${path.join('.')} breaks the contract: ${JSON.stringify(result.issues)}`
                );
            }

            return result.value;
        }
    };
}

function isAsyncIterable(value: unknown): boolean {
    return typeof value === 'object' && value !== null && Symbol.asyncIterator in value;
}

/**
 * The renderer only talks to main through the oRPC client, so the whole UI is
 * testable by pointing it at a stub. No Electron process is started.
 *
 * Memory history, where the app uses hash history: tests need no URL. The
 * router and its QueryClient come from the app's own factory, and are returned
 * so a test can check what was invalidated or navigate.
 */
// The streams of the previous test, which main.tsx would never stop.
let stopStreams: (() => Promise<void>)[] = [];

export function renderRoute(path: string, api: ApiStub = createApiStub()) {
    setRpcLink(linkTo(api));
    stopStreams.forEach(stop => {
        // A stream that a test made fail has nothing to stop.
        stop().catch(() => undefined);
    });
    stopStreams = [followMainErrors(), followStartup()];

    const queryClient = createQueryClient();
    const router = createAppRouter(queryClient, createMemoryHistory({ initialEntries: [path] }));

    return { ...render(<RouterProvider router={router} />), queryClient, router };
}
