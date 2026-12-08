// shortcut: fixture data, until the Project and Coverage features read it from main.

import { sourcesOf } from './sources';

interface ProjectFixture {
    id: string;
    name: string;
    /** Percent of the counted Occurrences whose word is Known. */
    coverage: number;
    totalWords: number;
    knownWords: number;
    /** The Coverage target in percent, and where the nearest set value comes from. */
    target: number;
    targetSetOn: 'global' | 'project';
    /** Pooled counts every Source as one text; average takes the mean of the Source percents. */
    counting: 'pooled' | 'average';
    /** Gap words still unknown on the way to the target. */
    wordsLeft: number;
    /** The Word Lists of the Project and the words they hold. */
    lists: number;
    listWords: number;
    /** Words that occur in no other Project, are not Known and were never touched. */
    orphanWords: number;
}

export interface FakeProject extends ProjectFixture {
    sourceCount: number;
}

const fixtures: ProjectFixture[] = [
    {
        id: 'hoshi',
        name: '星降る森の旅人',
        coverage: 87.4,
        totalWords: 4812,
        knownWords: 3707,
        target: 95,
        targetSetOn: 'global',
        counting: 'pooled',
        wordsLeft: 214,
        lists: 4,
        listWords: 199,
        orphanWords: 412
    },
    {
        id: 'kaze',
        name: '風の図書館',
        coverage: 96.1,
        totalWords: 2140,
        knownWords: 1977,
        target: 95,
        targetSetOn: 'global',
        counting: 'pooled',
        wordsLeft: 0,
        lists: 2,
        listWords: 0,
        orphanWords: 96
    },
    {
        id: 'jpop',
        name: 'J-pop lyrics',
        coverage: 71,
        totalWords: 388,
        knownWords: 267,
        target: 90,
        targetSetOn: 'project',
        counting: 'average',
        wordsLeft: 64,
        lists: 2,
        listWords: 12,
        orphanWords: 51
    }
];

/** Mutable only so a test can empty it for the first-open state. */
export const projects: FakeProject[] = fixtures.map(project => ({
    ...project,
    sourceCount: sourcesOf(project.id).length
}));

export function fakeProject(id: string): FakeProject | undefined {
    return projects.find(project => project.id === id);
}

/** The Coverage target in Settings, General, which a Project uses until it sets its own. */
export const globalTarget = 95;

/** What the sidebar's status rows and Card Queue entry show. */
export const appStatus = {
    anki: 'connected',
    referenceData: { status: 'downloading', count: 1 },
    cardQueueCount: 12
} as const;
