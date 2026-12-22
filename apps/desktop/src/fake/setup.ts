import { useSyncExternalStore } from 'react';

// shortcut: fixture data, until the first start reads the Manifest and the download from main.

// A pace near a home connection, for the time left.
export const tokenizer = { build: 'UniDic 2025.12', totalMb: 384, doneMb: 161, mbPerMinute: 74 };

export const manifestUrl =
    'https://raw.githubusercontent.com/iuriioapps/michigo/main/manifest.json';

export const setupItems: {
    id: string;
    name: string;
    kind: 'dictionary' | 'names' | 'kanji' | 'jlpt' | 'frequency' | 'pitch';
    /** Megabytes, or undefined when the Manifest does not list a size. */
    sizeMb?: number;
    license: string;
}[] = [
    {
        id: 'jmdict',
        name: 'JMdict (English)',
        kind: 'dictionary',
        sizeMb: 15.6,
        license: 'CC BY-SA 4.0, EDRDG'
    },
    {
        id: 'jmnedict',
        name: 'JMnedict',
        kind: 'names',
        sizeMb: 11.4,
        license: 'CC BY-SA 4.0, EDRDG'
    },
    {
        id: 'kanjidic',
        name: 'KANJIDIC2',
        kind: 'kanji',
        sizeMb: 0.7,
        license: 'CC BY-SA 4.0, EDRDG, SKIP codes by Jack Halpern'
    },
    {
        id: 'jlpt',
        name: 'JLPT vocabulary list',
        kind: 'jlpt',
        sizeMb: 0.1,
        license: 'CC BY, Waller; CC BY-SA 4.0, yomitan-jlpt-vocab'
    },
    { id: 'jiten', name: 'Jiten global list', kind: 'frequency', license: 'CC BY-SA 4.0, Jiten' },
    {
        id: 'unidic-pitch',
        name: 'UniDic Pitch dictionary',
        kind: 'pitch',
        sizeMb: 3.6,
        license: 'BSD 3-clause, NINJAL'
    }
];

let tokenizerInstalled = true;

/**
 * Whether the Tokenizer dictionary is installed, which the start-up check reads. The fixture app
 * starts with it installed, so it opens on its screens; tests set it to see a new install.
 * shortcut: a fixture flag, until main reports the Tokenizer dictionary on start.
 */
export function isTokenizerInstalled(): boolean {
    return tokenizerInstalled;
}

export function setTokenizerInstalled(installed: boolean) {
    tokenizerInstalled = installed;
}

export type DownloadFailure = 'offline' | 'interrupted' | 'disk' | 'mismatch';

/** What went wrong on the first start: the download, the Manifest, Reference data items. */
export interface SetupProblems {
    download?: DownloadFailure;
    manifest: 'ok' | 'unreachable' | 'newer';
    /** Reference data items that could not be downloaded; they never block the start. */
    failedItems: readonly string[];
}

/** The space the Tokenizer dictionary needs while it unpacks, and what the disk has. */
export const diskSpace = { neededGb: 1.5, freeGb: 0.9 };

/** The host of another Manifest the learner chose, for its warning. */
export const otherManifestHost = 'manifests.example.org';

const noProblems: SetupProblems = { manifest: 'ok', failedItems: [] };
let problems = noProblems;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
    listeners.add(listener);

    return () => {
        listeners.delete(listener);
    };
}

/**
 * Sets what goes wrong on the first start; tests set each state with it, and Retry clears it.
 * shortcut: a fixture store, until main reports the download and the Manifest.
 */
export function setSetupProblems(next: Partial<SetupProblems> | 'none') {
    problems = next === 'none' ? noProblems : { ...problems, ...next };
    listeners.forEach(listener => listener());
}

export function useSetupProblems(): SetupProblems {
    return useSyncExternalStore(subscribe, () => problems);
}
