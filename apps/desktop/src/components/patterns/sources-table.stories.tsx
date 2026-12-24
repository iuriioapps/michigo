import { expect, fn, screen, waitFor, within } from 'storybook/test';

import preview from '../../../.storybook/preview';
import { Button } from '../ui/button';
import { EmptyState } from '../ui/empty-state';
import { SourcesTable, type SourcesTableGroup, type SourcesTableSource } from './sources-table';

const titles = ['長い旅のあと', '春の花畑', '古い村の雪', '討伐の旅', '森の図書館'];

function episode(
    number: number,
    n: number,
    coverage?: number,
    gapWords = 31 + n
): SourcesTableSource {
    const source = {
        id: `s${number}-${n}`,
        title: `S0${number}E${String(n).padStart(2, '0')} ${titles[(n - 1) % titles.length]}`,
        format: n % 3 === 0 ? 'Subtitles (ASS)' : 'Subtitles (SRT)',
        target: 95
    };

    return coverage === undefined
        ? source
        : { ...source, words: 642 + n * 7, unknown: 88 + n, coverage, gapWords };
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
    title: '旅のメモ 第1巻',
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
        className: 'h-120',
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
        onDropFiles: fn(),
        onRename: fn(),
        onDelete: fn()
    }
});

/** The fixture groups with the first Sources of Season 1 replaced. */
function withSources(...sources: SourcesTableSource[]): SourcesTableGroup[] {
    const [first, ...rest] = groups;

    return [{ ...first!, sources: [...sources, ...first!.sources.slice(sources.length)] }, ...rest];
}

/** A drag event at a point of `element`: `top`, `bottom` or its middle. */
function fire(type: string, element: Element, init: DragEventInit, at?: 'top' | 'bottom') {
    const box = element.getBoundingClientRect();
    const y =
        at === 'top' ? box.top + 2 : at === 'bottom' ? box.bottom - 2 : box.top + box.height / 2;
    element.dispatchEvent(
        new DragEvent(type, {
            bubbles: true,
            cancelable: true,
            clientX: box.left + box.width / 2,
            clientY: y,
            ...init
        })
    );
}

const frame = () => new Promise(requestAnimationFrame);

// Pragmatic runs one drag per page, so a held drag ends before the next story starts.
function endDrag() {
    document.body.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true }));
    document.body.dispatchEvent(new DragEvent('dragend', { bubbles: true }));
}

// A one-theme story has the whole width; the Title column gets what the fixed columns leave.
const wide = 'h-120 min-w-240';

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

// Held still mid-drag: the Source lifts, and the line shows where it lands. The faded row
// is a placeholder whose name travels in the preview, so contrast skips it.
export const DragInProgress = meta.story({
    parameters: {
        themes: 'light',
        a11y: { config: { rules: [{ id: 'color-contrast', selector: ':not([data-dragging] *)' }] } }
    },
    // A short Season 1, so the dragged row is on screen.
    args: { className: wide, groups: [season(1, 3, false), groups[1]!] },
    beforeEach: () => endDrag,
    play: async ({ canvas }) => {
        const dataTransfer = new DataTransfer();
        // A drag starts on the draggable row, from a point over its handle, which is hidden
        // from assistive technology and so has no name.
        const row = canvas.getByRole('row', { name: /旅のメモ/ });
        const handle = within(row).getByRole('button', { hidden: true, name: '' });
        const { x, y } = handle.getBoundingClientRect();
        fire('dragstart', row, { dataTransfer, clientX: x + 8, clientY: y + 8 });
        await frame();
        const target = canvas.getByRole('row', { name: /^S01E02/ });
        fire('dragenter', target, { dataTransfer }, 'top');
        fire('dragover', target, { dataTransfer }, 'top');
        await waitFor(() => expect(target).toHaveAttribute('data-edge', 'top'));
    }
});

export const DragInProgressDark = meta.story({
    ...DragInProgress.input,
    parameters: { ...DragInProgress.input.parameters, themes: 'dark' }
});

// Files from the OS held over a group row: they would import into Season 2.
export const FileDropTarget = meta.story({
    parameters: { themes: 'light' },
    args: { className: wide },
    beforeEach: () => endDrag,
    play: async ({ canvas }) => {
        const dataTransfer = new DataTransfer();
        for (const name of ['hoshi_s02e11.srt', 'hoshi_s02e12.srt', 'hoshi_s02e13.srt']) {
            dataTransfer.items.add(new File([''], name));
        }
        const target = canvas.getByText('Season 2').closest('tr')!;
        fire('dragenter', target, { dataTransfer });
        fire('dragover', target, { dataTransfer });
        await waitFor(() => expect(target).toHaveAttribute('data-files'));
    }
});

export const FileDropTargetDark = meta.story({
    ...FileDropTarget.input,
    parameters: { themes: 'dark' }
});

// A stored Project until groups are stored: no counts, no menu and no drag.
export const ReadOnly = meta.story({
    args: { readOnly: true, groups: [], ungrouped: [episode(1, 1), episode(1, 2)] }
});

// 3,000 Sources in 30 groups; only the rows in the scroll box are in the DOM. For scrolling by
// hand; the windowing has its test in `data-table.test.tsx`.
export const ThreeThousandSources = meta.story({
    tags: ['!test'],
    args: {
        groups: Array.from({ length: 30 }, (_, g) => season(g + 1, 100, false)),
        ungrouped: []
    }
});
