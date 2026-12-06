import preview from '../../../.storybook/preview';
import { NumberStepper } from './number-stepper';

const meta = preview.meta({
    component: NumberStepper,
    args: {
        label: 'Text size',
        decreaseLabel: 'Smaller text',
        increaseLabel: 'Larger text',
        min: 0.8,
        max: 2,
        step: 0.1,
        format: { style: 'percent' },
        defaultValue: 1
    }
});

export const Value = meta.story();

export const AtMinimum = meta.story({ args: { defaultValue: 0.8 } });

export const AtMaximum = meta.story({
    args: {
        label: 'Snapshots to keep',
        decreaseLabel: 'Fewer',
        increaseLabel: 'More',
        min: 1,
        max: 30,
        step: 1,
        format: undefined,
        defaultValue: 30
    }
});
