import { Progress as BaseProgress } from '@base-ui/react/progress';

import { cn } from '@/lib/utils';

const sizes = {
    4: 'h-1 rounded-[2px]',
    8: 'h-2 rounded-sm'
} as const;

export type ProgressSize = keyof typeof sizes;

export interface ProgressProps extends BaseProgress.Root.Props {
    /** 8 only on the first start, where the download fills the screen. */
    size?: ProgressSize;
}

/**
 * Work toward an end, such as a download. `value={null}` is indeterminate, while the total is
 * unknown. The caller names it with `aria-label` and shows the value text beside it.
 */
export function Progress({ size = 4, ...props }: ProgressProps) {
    return (
        <BaseProgress.Root {...props}>
            <BaseProgress.Track
                className={cn('block min-w-20 overflow-hidden bg-border', sizes[size])}
            >
                <BaseProgress.Indicator className="h-full rounded-[inherit] bg-primary transition-[width] duration-normal ease-default data-indeterminate:ml-[35%] data-indeterminate:w-[30%]" />
            </BaseProgress.Track>
        </BaseProgress.Root>
    );
}
