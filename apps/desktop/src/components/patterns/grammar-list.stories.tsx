import { fn } from 'storybook/test';

import preview from '../../../.storybook/preview';
import { Button } from '../ui/button';
import { GrammarList, type GrammarListPattern } from './grammar-list';

const patterns: GrammarListPattern[] = [
    {
        id: 'teshimau',
        pattern: '〜てしまう',
        meaning: 'to do completely; to do by accident',
        count: 41,
        known: false,
        examples: [
            {
                id: 't1',
                before: '遅れ',
                match: 'てしまって',
                after: '、ごめんなさい',
                source: '第2話'
            },
            { id: 't2', before: '全部忘れ', match: 'てしまった', after: 'よ', source: '第1話' }
        ]
    },
    {
        id: 'nakereba',
        pattern: '〜なければならない',
        meaning: 'must; have to',
        count: 2,
        known: false,
        examples: [
            { id: 'n1', before: 'もう行か', match: 'なければならない', after: '', source: '第3話' },
            { id: 'n2', before: '急が', match: 'なければならない', after: '', source: '第12話' }
        ]
    },
    {
        id: 'nagara',
        pattern: '〜ながら',
        meaning: 'while doing',
        count: 58,
        known: true,
        examples: []
    }
];

// The preview draws every story in light and dark, so each named section appears twice.
const parameters = { a11y: { config: { rules: [{ id: 'landmark-unique', enabled: false }] } } };

const meta = preview.meta({
    component: GrammarList,
    parameters,
    args: { patterns, onKnownChange: fn(), onShowAll: fn() }
});

export const ProjectScope = meta.story({
    args: {
        scope: (
            <Button size="sm">
                <span className="text-muted">Scope</span>Whole Project
            </Button>
        )
    }
});

/** A Source's tab: its own examples, with no Source link and no Show all. */
export const Source = meta.story({ args: { showSource: false, onShowAll: undefined } });

export const AllKnown = meta.story({
    args: { patterns: patterns.map(item => ({ ...item, known: true })) }
});
