import { fn } from 'storybook/test';

import preview from '../../../.storybook/preview';
import { CoverageMeter, type CoverageMeterProps } from './coverage-meter';

const project: CoverageMeterProps = {
    open: false,
    onOpenChange: fn(),
    scope: { kind: 'project', sources: 28, average: false },
    coverage: 87.4,
    knownWords: 3707,
    totalWords: 4812,
    target: 95,
    targetSetOn: 'global',
    wordsLeft: 214,
    jlpt: [
        { level: 5, words: 612, known: 598 },
        { level: 4, words: 588, known: 541 },
        { level: 3, words: 1204, known: 1002 },
        { level: 2, words: 1096, known: 802 },
        { level: 1, words: 842, known: 431 },
        { level: null, words: 470, known: 333 }
    ],
    onShowGapWords: fn(),
    onChangeTarget: fn()
};

const source: CoverageMeterProps = {
    ...project,
    scope: { kind: 'source' },
    coverage: 85.9,
    knownWords: 563,
    totalWords: 655,
    targetSetOn: 'project',
    wordsLeft: 22,
    jlpt: [
        { level: 5, words: 182, known: 180 },
        { level: 4, words: 140, known: 131 },
        { level: 3, words: 128, known: 108 },
        { level: 2, words: 96, known: 74 },
        { level: 1, words: 52, known: 30 },
        { level: null, words: 57, known: 40 }
    ]
};

const jlptOff: CoverageMeterProps = {
    ...source,
    knownWords: 467,
    totalWords: 543,
    wordsLeft: 41,
    jlpt: undefined
};

const reached: CoverageMeterProps = {
    ...project,
    scope: { kind: 'project', sources: 1, average: false },
    coverage: 96.1,
    knownWords: 1977,
    totalWords: 2140,
    wordsLeft: 0,
    jlpt: undefined
};

const meta = preview.meta({
    component: CoverageMeter,
    args: project,
    decorators: [Story => <div className="flex justify-end">{Story()}</div>]
});

// The details portal out of the side-by-side panels, so each open story has a dark twin.
const light = { parameters: { themes: 'light' } } as const;
const dark = { parameters: { themes: 'dark' } } as const;

/** The rings in a Project header. */
export const ClosedProject = meta.story();

/** The rings in a Source header. */
export const ClosedSource = meta.story({ args: source });

/** No word is Known yet, so nothing is covered. */
export const NoKnownWords = meta.story({
    args: { ...project, coverage: 0, knownWords: 0, wordsLeft: 1630 }
});

/** The details of a Project, counted as one text, with the JLPT table. */
export const OpenProject = meta.story({ ...light, args: { open: true } });

export const OpenProjectDark = meta.story({ ...dark, args: { open: true } });

/** The details of a Source, which reaches for its Project's target. */
export const OpenSource = meta.story({ ...light, args: { ...source, open: true } });

export const OpenSourceDark = meta.story({ ...dark, args: { ...source, open: true } });

/** The JLPT table is off in Settings, or no JLPT list is active. */
export const JlptOff = meta.story({ ...light, args: { ...jlptOff, open: true } });

export const JlptOffDark = meta.story({ ...dark, args: { ...jlptOff, open: true } });

/** The target is reached, so there are no Gap words to show. */
export const TargetReached = meta.story({ ...light, args: { ...reached, open: true } });

export const TargetReachedDark = meta.story({ ...dark, args: { ...reached, open: true } });

/** A Project counted as the average of its Sources. */
export const OpenAverage = meta.story({
    ...light,
    args: { open: true, scope: { kind: 'project', sources: 28, average: true } }
});

export const OpenAverageDark = meta.story({ ...OpenAverage.input, ...dark });

/** A Project with no words yet: every ring reads 0. */
export const NoWords = meta.story({
    args: { ...project, coverage: 0, knownWords: 0, totalWords: 0, wordsLeft: 0, jlpt: undefined }
});
