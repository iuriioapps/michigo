import { fn } from 'storybook/test';

import preview from '../../../.storybook/preview';
import { WordViewBar } from './word-view-bar';
import type { ScopeTree } from './scope-picker';

const tree: ScopeTree = {
    id: 'project',
    count: 4812,
    groups: [
        {
            id: 'volume',
            name: '旅のメモ',
            lang: 'ja',
            sources: [
                { id: 'chapter-1', title: '第1話', lang: 'ja', count: 655 },
                { id: 'chapter-2', title: '第2話', lang: 'ja', count: 702 }
            ]
        }
    ],
    ungrouped: [{ id: 'special', title: '特別編', lang: 'ja', count: 318 }]
};

const meta = preview.meta({
    component: WordViewBar,
    args: {
        scope: { tree, value: 'project' },
        known: 'unknown',
        knownCounts: { unknown: 1105, gap: 214, known: 3707, all: 4812 },
        search: '',
        searchOpen: false,
        pillCount: 1,
        addable: ['partOfSpeech', 'wordList', 'kind', 'likelyName', 'jlpt', 'frequency'],
        onScopeChange: fn(),
        onKnownChange: fn(),
        onSearchChange: fn(),
        onSearchOpenChange: fn(),
        onAddFilter: fn(),
        onExport: fn()
    }
});

/** Project: Words, with the Scope menu and one pill. */
export const Project = meta.story();

/** Source: Words, whose Scope is fixed. */
export const SourceScope = meta.story({
    args: {
        scope: 'source',
        knownCounts: { unknown: 188, gap: 41, known: 467, all: 655 },
        pillCount: 0
    }
});

/** The Word Bank: no Scope and no Gap words, Export CSV in its header. */
export const WordBank = meta.story({
    args: {
        scope: undefined,
        known: 'all',
        knownCounts: { unknown: 2318, gap: 0, known: 9904, all: 12222 },
        onExport: undefined
    }
});

/** The search field open in place of its button. */
export const SearchOpen = meta.story({ args: { searchOpen: true, search: 'まほう' } });

/** While the file is written. */
export const Exporting = meta.story({ args: { exporting: true } });

/** A narrow window: the row wraps. */
export const Narrow = meta.story({
    decorators: [Story => <div className="w-150">{Story()}</div>]
});
