import preview from '../../../.storybook/preview';
import { CollapsibleRow } from './collapsible-row';
import { Meta } from './meta';

const meta = preview.meta({
    component: CollapsibleRow,
    args: {
        label: 'Season 1',
        summary: (
            <>
                <span className="font-semibold text-heading">Season 1</span>
                <Meta>16 Sources</Meta>
            </>
        ),
        children: <p className="py-2 pl-8 text-[13px]">Episode 1 to 16</p>
    }
});

export const Open = meta.story({ args: { defaultOpen: true } });

export const Closed = meta.story();

export const ClosedInDialog = meta.story({
    args: {
        label: 'Show the 3 skipped files',
        summary: (
            <>
                <span className="text-[13px]">Skipped</span>
                <Meta>3 files</Meta>
            </>
        )
    }
});
