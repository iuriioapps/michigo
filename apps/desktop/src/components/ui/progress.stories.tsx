import preview from '../../../.storybook/preview';
import { Progress } from './progress';

const meta = preview.meta({ component: Progress });

export const Size4 = meta.story({
    render: () => (
        <div className="flex items-center gap-2">
            <Progress
                aria-label="JMdict"
                value={43}
                getAriaValueText={() => '18 of 42 MB'}
                className="grow"
            />
            <span className="w-23 text-[13px] text-muted tabular-nums">18 of 42 MB</span>
        </div>
    )
});

export const Size8 = meta.story({
    render: () => (
        <div className="flex items-center gap-2">
            <Progress aria-label="Tokenizer dictionary" value={71} size={8} className="grow" />
            <span className="w-23 text-[13px] text-muted tabular-nums">71%</span>
        </div>
    )
});

export const Indeterminate = meta.story({
    args: { 'aria-label': 'Building index', 'value': null }
});
