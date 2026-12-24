// shortcut: fixture data for everything but the name, until the Coverage features read it from main.

import type { Project, ProjectCoverage } from '@michigo/core/schemas';

import { sourcesOf } from './sources';

interface ProjectFixture {
    id: string;
    /** The id that main's stub lists it by, because main makes only UUIDs. */
    uuid: string;
    name: string;
    /** Percent of the counted Occurrences whose word is Known. */
    coverage: number;
    totalWords: number;
    knownWords: number;
    /** The Unrecognized pieces among the unknown words. The samples do not say. */
    unrecognized?: number;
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

export interface FakeProject extends Omit<ProjectFixture, 'uuid'> {
    /** Missing until main has counted the Sources of a stored Project. */
    sourceCount: number | undefined;
}

const fixtures: ProjectFixture[] = [
    {
        id: 'hoshi',
        uuid: '00000000-0000-4000-8000-000000000001',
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
        uuid: '00000000-0000-4000-8000-000000000002',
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
        uuid: '00000000-0000-4000-8000-000000000003',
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

export const projects: readonly (FakeProject & { uuid: string })[] = fixtures.map(project => ({
    ...project,
    sourceCount: sourcesOf(project.id).length
}));

export function fakeProject(id: string): FakeProject | undefined {
    return projects.find(project => project.id === id || project.uuid === id);
}

/** A stored Project before main has counted it. `withCoverage` adds the counts. */
export function emptyProject({ id, name }: Project): FakeProject {
    return {
        id,
        name,
        coverage: 0,
        totalWords: 0,
        knownWords: 0,
        target: globalTarget,
        targetSetOn: 'global',
        counting: 'pooled',
        wordsLeft: 0,
        // Names and Stopwords, which every Project has.
        lists: 2,
        listWords: 0,
        orphanWords: 0,
        sourceCount: undefined
    };
}

export const withCoverage = (
    project: FakeProject,
    coverage: ProjectCoverage | undefined
): FakeProject =>
    coverage === undefined
        ? project
        : {
              ...project,
              coverage: coverage.percent,
              totalWords: coverage.words,
              knownWords: coverage.knownWords,
              unrecognized: coverage.unrecognized,
              wordsLeft: coverage.gapWords,
              target: coverage.target,
              targetSetOn: coverage.targetSetOn,
              counting: coverage.counting,
              sourceCount: coverage.sources
          };

/** The Coverage target in Settings, General, which a Project uses until it sets its own. */
export const globalTarget = 95;

/** What the sidebar's status rows and Card Queue entry show. */
export const appStatus = {
    anki: 'connected',
    referenceData: { status: 'downloading', count: 1 },
    cardQueueCount: 12
} as const;
