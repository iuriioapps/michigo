// shortcut: fixture data, until the Grammar feature reads Grammar Patterns from main.

export interface FakePattern {
    id: string;
    /** The pattern as the learner reads it, such as 〜てしまう. */
    pattern: string;
    meaning: string;
    known: boolean;
    /** Times it occurs in a whole Project. */
    occurrences: number;
    /** Sentences that use it, the pattern's own words in `match`. Invented, like every fixture. */
    examples: { id: string; before: string; match: string; after: string; source: string }[];
}

export const grammarPatterns: FakePattern[] = [
    {
        id: 'teshimau',
        pattern: '〜てしまう',
        meaning: 'to do completely; to do by accident, with regret',
        known: false,
        occurrences: 41,
        examples: [
            {
                id: 't1',
                before: '遅れ',
                match: 'てしまって',
                after: '、ごめんなさい',
                source: '第2話'
            },
            { id: 't2', before: '全部忘れ', match: 'てしまった', after: 'よ', source: '第1話' },
            {
                id: 't3',
                before: '手紙をなくし',
                match: 'てしまった',
                after: 'の？',
                source: '第4話'
            }
        ]
    },
    {
        id: 'nakereba',
        pattern: '〜なければならない',
        meaning: 'must; have to',
        known: false,
        occurrences: 17,
        examples: [
            { id: 'n1', before: 'もう行か', match: 'なければならない', after: '', source: '第3話' },
            {
                id: 'n2',
                before: '村を守ら',
                match: 'なければならない',
                after: 'んだ',
                source: '第11話'
            },
            { id: 'n3', before: '急が', match: 'なければならない', after: '', source: '第12話' }
        ]
    },
    {
        id: 'takotogaaru',
        pattern: '〜たことがある',
        meaning: 'have done before',
        known: false,
        occurrences: 9,
        examples: [
            {
                id: 'k1',
                before: 'その名前を聞い',
                match: 'たことがある',
                after: '',
                source: '旅のメモ 第1巻'
            }
        ]
    },
    {
        id: 'nagara',
        pattern: '〜ながら',
        meaning: 'while doing',
        known: true,
        occurrences: 58,
        examples: [
            { id: 'g1', before: '歩き', match: 'ながら', after: '話そうか', source: '第1話' }
        ]
    },
    {
        id: 'tai',
        pattern: '〜たい',
        meaning: 'want to do',
        known: true,
        occurrences: 33,
        examples: [{ id: 'a1', before: '雪を見', match: 'たい', after: '', source: '第3話' }]
    }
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
