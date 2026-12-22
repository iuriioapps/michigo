import preview from '../../../.storybook/preview';
import { CoverageBar } from './coverage-bar';

const meta = preview.meta({
    component: CoverageBar,
    args: { 'aria-label': 'Coverage', 'target': 95, 'value': 87.4, 'size': 6 }
});

export const Size4 = meta.story({
    render: () => (
        <div className="flex items-center gap-2">
            <CoverageBar aria-label="Coverage" value={88} target={95} className="grow" />
            <span className="w-12 text-right text-sm tabular-nums">88%</span>
        </div>
    )
});

export const Size6 = meta.story();

export const Reached = meta.story({ args: { value: 96.1 } });

/** No target set: no notch. */
export const NoTarget = meta.story({ args: { target: undefined } });

export const Empty = meta.story({ args: { value: 0 } });

export const Full = meta.story({ args: { value: 100 } });
