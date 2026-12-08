// shortcut: fixture data, until the Grammar feature reads Grammar Patterns from main.

export interface FakePattern {
    id: string;
    /** The pattern as the learner reads it, such as 〜てしまう. */
    pattern: string;
    meaning: string;
    known: boolean;
    /** Times it occurs in a whole Project. */
    occurrences: number;
}

export const grammarPatterns: FakePattern[] = [
    {
        id: 'teshimau',
        pattern: '〜てしまう',
        meaning: 'to do completely; to do by accident, with regret',
        known: false,
        occurrences: 41
    },
    {
        id: 'nakereba',
        pattern: '〜なければならない',
        meaning: 'must; have to',
        known: false,
        occurrences: 17
    },
    {
        id: 'takotogaaru',
        pattern: '〜たことがある',
        meaning: 'have done before',
        known: false,
        occurrences: 9
    },
    { id: 'nagara', pattern: '〜ながら', meaning: 'while doing', known: true, occurrences: 58 },
    { id: 'tai', pattern: '〜たい', meaning: 'want to do', known: true, occurrences: 33 }
];

export function fakePattern(id: string): FakePattern | undefined {
    return grammarPatterns.find(pattern => pattern.id === id);
}

/**
 * How often a pattern occurs in a share of the Project's Sources, at least once.
 * shortcut: a share of the Project's count stands in, until Grammar counts per Source.
 */
export function patternCount(pattern: FakePattern, share: number): number {
    return Math.max(1, Math.round(pattern.occurrences * share));
}
