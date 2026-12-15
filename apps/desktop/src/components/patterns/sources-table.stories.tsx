import { expect, fn, screen } from 'storybook/test';

import preview from '../../../.storybook/preview';
import { Button } from '../ui/button';
import { EmptyState } from '../ui/empty-state';
import { SourcesTable, type SourcesTableGroup, type SourcesTableSource } from './sources-table';

const titles = [
    '冒険の終わり',
    '別に魔法じゃなくたって…',
    '人を殺す魔法',
    '討伐の旅',
    '魂の眠る地'
];

function episode(
    number: number,
    n: number,
    coverage: number | undefined,
    gapWords = 31 + n
): SourcesTableSource {
    const source = {
        id: `s${number}-${n}`,
        title: `S0${number}E${String(n).padStart(2, '0')} ${titles[(n - 1) % titles.length]}`,
        format: n % 3 === 0 ? 'Subtitles (ASS)' : 'Subtitles (SRT)',
        words: 642 + n * 7,
        unknown: 88 + n,
        target: 95
    };

    return coverage === undefined ? source : { ...source, coverage, gapWords };
}

function season(n: number, size: number, collapsed: boolean, coverage = 88): SourcesTableGroup {
    return {
        id: `g${n}`,
        name: `Season ${n}`,
        collapsed,
        words: 3120,
        unknown: 702,
        coverage,
        target: 95,
        gapWords: 131,
        sources: Array.from({ length: size }, (_, i) => episode(n, i + 1, 91.2 - i * 0.3))
    };
}

const book: SourcesTableSource = {
    id: 'book-1',
    title: '原作 第1巻 第1話',
    format: 'Text (pasted)',
    words: 655,
    unknown: 188,
    coverage: 85.9,
    target: 95,
    gapWords: 41
};

const groups = [season(1, 16, false), season(2, 10, true, 85.1)];

const meta = preview.meta({
    component: SourcesTable,
    args: {
        className: 'h-[480px]',
        groups,
        ungrouped: [book],
        // Plain anchors stand in for the router links the feature renders.
        renderSourceLink: (_id, { children, ...props }) => (
            <a href="#source" {...props}>
                {children}
            </a>
        ),
        onCollapseChange: fn(),
        onMoveSource: fn(),
        onMoveGroup: fn(),
        onImportHere: fn(),
        onRename: fn(),
        onDelete: fn()
    }
});

/** The fixture groups with the first Sources of Season 1 replaced. */
function withSources(...sources: SourcesTableSource[]): SourcesTableGroup[] {
    const [first, ...rest] = groups;

    return [{ ...first!, sources: [...sources, ...first!.sources.slice(sources.length)] }, ...rest];
}

// A one-theme story has the whole width; the Title column gets what the fixed columns leave.
const wide = 'h-[480px] min-w-[960px]';

// The Project with its groups, one open and one collapsed, then Ungrouped.
export const Project = meta.story({});

export const CollapsedGroups = meta.story({
    args: { groups: groups.map(group => ({ ...group, collapsed: true })) }
});

// Sources at their target show "Reached" for Gap words and a green bar.
export const TargetReached = meta.story({
    args: {
        groups: withSources(episode(1, 1, 96.4, 0), episode(1, 2, 95, 0))
    }
});

// The list is in; Coverage still arrives per row from its second call.
export const CoveragePending = meta.story({
    args: {
        groups: withSources(episode(1, 1, 91.2), episode(1, 2, undefined), episode(1, 3, undefined))
    }
});

// Wide, so the placeholder rows fit and the empty scroll box needs no keyboard access.
export const Loading = meta.story({
    args: { className: wide, loading: true, groups: [], ungrouped: [] }
});

export const Empty = meta.story({
    args: {
        groups: [],
        ungrouped: [],
        empty: (
            <EmptyState
                size="compact"
                heading="No Sources yet"
                description="Paste text, or drop subtitle files, lyrics or a folder here."
                action={<Button size="sm">Add Source</Button>}
            />
        )
    }
});

// The menu portals out of the side-by-side panels, so the open story has a dark twin.
export const GroupMenuOpen = meta.story({
    parameters: { themes: 'light' },
    args: { className: wide },
    play: async ({ canvas, userEvent }) => {
        await userEvent.click(canvas.getByRole('button', { name: 'Menu for Season 1' }));
        await expect(
            await screen.findByRole('menuitem', { name: 'Import here' })
        ).toBeInTheDocument();
    }
});

export const GroupMenuOpenDark = meta.story({
    ...GroupMenuOpen.input,
    parameters: { themes: 'dark' }
});
