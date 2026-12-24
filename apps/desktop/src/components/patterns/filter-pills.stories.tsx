import { expect, fn, screen } from 'storybook/test';

import preview from '../../../.storybook/preview';
import { Button } from '../ui/button';
import { EmptyState } from '../ui/empty-state';
import { FilterPills, type FilterPill } from './filter-pills';

const names: FilterPill = {
    property: 'names',
    open: false,
    values: [
        { value: 'only', label: 'names only', count: 44, checked: false },
        { value: 'without', label: 'without names', count: 1061, checked: true }
    ]
};

const jlpt: FilterPill = {
    property: 'jlpt',
    open: false,
    values: [
        { value: 'n5', label: 'N5', count: 12, checked: false },
        { value: 'n4', label: 'N4', count: 41, checked: false },
        { value: 'n3', label: 'N3', count: 128, checked: true },
        { value: 'n2', label: 'N2', count: 166, checked: true },
        { value: 'n1', label: 'N1', count: 203, checked: false },
        { value: 'none', label: 'No level', count: 511, checked: false, separated: true }
    ]
};

const kind: FilterPill = {
    property: 'kind',
    open: true,
    values: [
        { value: 'word', label: 'Word', count: 1016, checked: false },
        { value: 'compound', label: 'Compound', count: 8, checked: false },
        { value: 'unrecognized', label: 'Unrecognized', count: 37, checked: true }
    ]
};

const frequency: FilterPill = {
    property: 'frequency',
    open: true,
    range: { from: 1, to: 5000, includeUnranked: false }
};

const meta = preview.meta({
    component: FilterPills,
    args: {
        pills: [names, jlpt],
        addable: ['partOfSpeech', 'wordList', 'kind', 'likelyName', 'frequency'],
        onAdd: fn(),
        onOpenChange: fn(),
        onValuesChange: fn(),
        onRangeChange: fn(),
        onRemove: fn(),
        onResetSort: fn(),
        onClear: fn()
    }
});

/** Two pills, and the sort pill because the sort is not the default. */
export const Pills = meta.story({
    args: { sort: { label: 'Frequency rank, lowest first', defaultLabel: 'Occurrences' } }
});

// Popups portal out of the side-by-side panels, so each open story has a dark twin.
const light = { parameters: { themes: 'light' } } as const;
const dark = { parameters: { themes: 'dark' } } as const;

/** The property menu: Names is a pill, so it is left out. */
export const AddFilterOpen = meta.story({
    ...light,
    args: {
        pills: [names],
        addable: ['partOfSpeech', 'wordList', 'kind', 'likelyName', 'jlpt', 'frequency']
    },
    play: async ({ canvas, userEvent }) => {
        await userEvent.click(canvas.getByRole('button', { name: 'Add filter' }));
        await expect(
            await screen.findByRole('menuitem', { name: 'JLPT level' })
        ).toBeInTheDocument();
        await expect(screen.queryByRole('menuitem', { name: 'Names' })).toBeNull();
    }
});

export const AddFilterOpenDark = meta.story({ ...AddFilterOpen.input, ...dark });

const jlptOpen = { args: { pills: [{ ...jlpt, open: true }] } };

/** JLPT level open: checkbox items with a count each. */
export const JlptOpen = meta.story({ ...light, ...jlptOpen });

export const JlptOpenDark = meta.story({ ...dark, ...jlptOpen });

/** Kind open, one value checked. */
export const KindOpen = meta.story({ ...light, args: { pills: [kind] } });

export const KindOpenDark = meta.story({ ...dark, args: { pills: [kind] } });

const failed: FilterPill = { property: 'kind', open: true, values: [], state: 'failed' };

export const ValuesFailed = meta.story({ ...light, args: { pills: [failed] } });

export const ValuesFailedDark = meta.story({ ...dark, args: { pills: [failed] } });

/** Names open: one value at a time. */
export const NamesOpen = meta.story({ ...light, args: { pills: [{ ...names, open: true }] } });

export const NamesOpenDark = meta.story({ ...dark, args: { pills: [{ ...names, open: true }] } });

/** Frequency rank open: a range. */
export const FrequencyOpen = meta.story({ ...light, args: { pills: [frequency] } });

export const FrequencyOpenDark = meta.story({ ...dark, args: { pills: [frequency] } });

/** No word matches: the table's empty state offers Clear filters too. */
export const NoMatch = meta.story({
    args: { pills: [jlpt, { ...kind, open: false }] },
    render: args => (
        <div className="flex flex-col gap-3">
            <FilterPills {...args} />
            <EmptyState
                heading="No words match these filters"
                description="Remove a pill or clear them all."
                action={<Button size="sm">Clear filters</Button>}
            />
        </div>
    )
});

/** The frequency pill's summary for an open range, and for unranked words. */
export const FrequencyRanges = meta.story({
    args: {
        pills: [
            { ...frequency, open: false, range: { from: 2000, to: null, includeUnranked: false } },
            { ...frequency, open: false, range: { from: null, to: 500, includeUnranked: true } },
            { ...frequency, open: false, range: { from: null, to: null, includeUnranked: true } }
        ]
    }
});

/** No pill yet: only Add filter. */
export const NoPills = meta.story({ args: { pills: [] } });

/** Every property is a pill already, so Add filter is disabled. */
export const NothingToAdd = meta.story({ args: { addable: [] } });
