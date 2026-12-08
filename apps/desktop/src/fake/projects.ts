// shortcut: fixture data, until the Project and Coverage features read it from main.

export interface FakeProject {
    id: string;
    name: string;
    sourceCount: number;
    /** Percent of the counted Occurrences whose word is Known. */
    coverage: number;
    totalWords: number;
    knownWords: number;
    /** The Coverage target in percent, and where the nearest set value comes from. */
    target: number;
    targetSetOn: 'global' | 'project';
    /** Gap words still unknown on the way to the target. */
    wordsLeft: number;
}

/** Mutable only so a test can empty it for the first-open state. */
export const projects: FakeProject[] = [
    {
        id: 'frieren',
        name: '葬送のフリーレン',
        sourceCount: 28,
        coverage: 87.4,
        totalWords: 4812,
        knownWords: 3707,
        target: 95,
        targetSetOn: 'global',
        wordsLeft: 214
    },
    {
        id: 'kino',
        name: 'キノの旅',
        sourceCount: 1,
        coverage: 96.1,
        totalWords: 2140,
        knownWords: 1977,
        target: 95,
        targetSetOn: 'global',
        wordsLeft: 0
    },
    {
        id: 'jpop',
        name: 'J-pop lyrics',
        sourceCount: 2,
        coverage: 71,
        totalWords: 388,
        knownWords: 267,
        target: 90,
        targetSetOn: 'project',
        wordsLeft: 64
    }
];

export function fakeProject(id: string): FakeProject | undefined {
    return projects.find(project => project.id === id);
}

/** What the sidebar's status rows and Card Queue entry show. */
export const appStatus = {
    anki: 'connected',
    referenceData: { status: 'downloading', count: 1 },
    cardQueueCount: 12
} as const;
