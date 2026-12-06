import { Meter } from '@base-ui/react/meter';

import { cn } from '@/lib/utils';

// 4 in tables, 6 on Project cards. The notch stands 5 px above the track at both sizes.
const tracks = {
    4: 'h-1 rounded-[2px]',
    6: 'h-1.5 rounded-[3px]'
} as const;

const notches = {
    4: 'h-3.5',
    6: 'h-4'
} as const;

const tones = {
    default: 'bg-primary',
    reached: 'bg-success-solid'
} as const;

export type CoverageBarSize = keyof typeof tracks;
export type CoverageBarTone = keyof typeof tones;

export interface CoverageBarProps extends Meter.Root.Props {
    size?: CoverageBarSize;
    /** `reached` once the value meets the target. */
    tone?: CoverageBarTone;
    /** The Coverage target, in the range of `value`, drawn as a notch. */
    target?: number;
}

/**
 * The share of a text the learner knows, against the Coverage target. The caller names it with
 * `aria-label` and puts the target in the value text (`getAriaValueText`).
 */
export function CoverageBar({
    size = 4,
    tone = 'default',
    target,
    min = 0,
    max = 100,
    ...props
}: CoverageBarProps) {
    return (
        <Meter.Root min={min} max={max} {...props}>
            <Meter.Track className={cn('relative block min-w-20 bg-border', tracks[size])}>
                <Meter.Indicator className={cn('h-full rounded-[inherit]', tones[tone])} />
                {target === undefined ? null : (
                    <span
                        aria-hidden
                        className={cn(
                            'absolute -top-[5px] -ml-px w-0.5 rounded-[1px] bg-heading',
                            notches[size]
                        )}
                        style={{
                            insetInlineStart: `${String(((target - min) / (max - min)) * 100)}%`
                        }}
                    />
                )}
            </Meter.Track>
        </Meter.Root>
    );
}
