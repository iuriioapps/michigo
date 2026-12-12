import { Meter } from '@base-ui/react/meter';
import { useTranslation } from 'react-i18next';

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

export type CoverageBarSize = keyof typeof tracks;

export interface CoverageBarProps extends Meter.Root.Props {
    size?: CoverageBarSize;
    /** The Coverage target, in percent, drawn as a notch. The bar turns green once it is met. */
    target?: number;
}

/**
 * The share of a text the learner knows, in percent, against the Coverage target. The caller
 * names it with `aria-label`; the value text says the target unless `getAriaValueText` replaces it.
 */
export function CoverageBar({ size = 4, target, value, ...props }: CoverageBarProps) {
    const { t } = useTranslation();
    const reached = target !== undefined && value >= target;

    return (
        <Meter.Root
            value={value}
            getAriaValueText={(_formatted, current) =>
                target === undefined
                    ? t('ui.coverageBar.value', { value: current })
                    : t('ui.coverageBar.valueWithTarget', { value: current, target })
            }
            {...props}
        >
            <Meter.Track className={cn('relative block min-w-20 bg-border', tracks[size])}>
                <Meter.Indicator
                    className={cn(
                        'h-full rounded-[inherit]',
                        reached ? 'bg-success-solid' : 'bg-primary'
                    )}
                />
                {target === undefined ? null : (
                    <span
                        aria-hidden
                        className={cn(
                            'absolute -top-[5px] -ms-px w-0.5 rounded-[1px] bg-heading',
                            notches[size]
                        )}
                        style={{
                            // Inline because the position is computed.
                            insetInlineStart: `${String(Math.min(Math.max(target, 0), 100))}%`
                        }}
                    />
                )}
            </Meter.Track>
        </Meter.Root>
    );
}
