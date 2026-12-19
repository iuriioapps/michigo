// shortcut: fixture data, until Reference data reports what is installed from main.

export type ReferenceStatus =
    | { kind: 'installed' }
    | { kind: 'off' }
    | { kind: 'update' }
    | { kind: 'building' }
    | { kind: 'skipped'; rows: number }
    | { kind: 'downloading'; done: number; total: number };

export interface ReferenceItem {
    id: string;
    name: string;
    /** Where it came from: the Manifest with its date, or a file with its revision. */
    origin: { kind: 'manifest'; date?: number } | { kind: 'file'; revision: number };
    status: ReferenceStatus;
    on: boolean;
    /** A built-in list that comes back when removed. */
    builtIn?: boolean;
}

export const manifestUrl =
    'https://raw.githubusercontent.com/iuriioapps/michigo/main/manifest.json';

export const dictionaries: ReferenceItem[] = [
    {
        id: 'jmdict',
        name: 'JMdict (English)',
        origin: { kind: 'manifest', date: Date.UTC(2026, 10, 1) },
        status: { kind: 'update' },
        on: true
    },
    {
        id: 'jmnedict',
        name: 'JMnedict',
        origin: { kind: 'manifest', date: Date.UTC(2026, 10, 1) },
        status: { kind: 'installed' },
        on: true
    },
    {
        id: 'kokugo',
        name: 'Kokugo jiten',
        origin: { kind: 'file', revision: 3 },
        status: { kind: 'off' },
        on: false
    },
    {
        id: 'kanjidic',
        name: 'KANJIDIC2 (kanji)',
        origin: { kind: 'manifest', date: Date.UTC(2026, 10, 1) },
        status: { kind: 'building' },
        on: true
    }
];

export const pitchDictionaries: ReferenceItem[] = [
    {
        id: 'accent',
        name: 'Accent dictionary',
        origin: { kind: 'file', revision: 1 },
        status: { kind: 'skipped', rows: 312 },
        on: true
    },
    {
        id: 'unidic-pitch',
        name: 'UniDic Pitch dictionary',
        origin: { kind: 'manifest' },
        status: { kind: 'downloading', done: 1.4, total: 3.6 },
        on: false
    }
];

export const jlptLists: ReferenceItem[] = [
    {
        id: 'jlpt-vocab',
        name: 'JLPT vocabulary list (unofficial)',
        origin: { kind: 'manifest' },
        status: { kind: 'installed' },
        on: true
    },
    {
        id: 'jlpt-n5-n1',
        name: 'jlpt-n5-n1',
        origin: { kind: 'file', revision: 1 },
        status: { kind: 'installed' },
        on: false
    }
];

export const frequencyLists: ReferenceItem[] = [
    {
        id: 'jiten',
        name: 'Jiten global list',
        origin: { kind: 'manifest', date: Date.UTC(2026, 9, 20) },
        status: { kind: 'installed' },
        on: true,
        builtIn: true
    },
    {
        id: 'bccwj',
        name: 'BCCWJ',
        origin: { kind: 'file', revision: 1 },
        status: { kind: 'installed' },
        on: false
    }
];

export interface FakeSnapshot {
    id: string;
    /** Milliseconds since the epoch, formatted on screen through the catalog. */
    at: number;
    reason: 'daily' | 'import' | 'update';
    /** The files of an import, for its reason. */
    files?: number;
}

export const snapshots: FakeSnapshot[] = [
    { id: 'snap-1', at: Date.UTC(2026, 10, 14, 9, 12), reason: 'daily' },
    { id: 'snap-2', at: Date.UTC(2026, 10, 13, 22, 5), reason: 'import', files: 46 },
    { id: 'snap-3', at: Date.UTC(2026, 10, 12, 8, 0), reason: 'update' }
];

export const backupFolder = '~/Backups/Michigo';
export const lastBackup = Date.UTC(2026, 10, 1, 10, 0);
