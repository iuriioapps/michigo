import { Radio } from '@base-ui/react/radio';
import { RadioGroup } from '@base-ui/react/radio-group';
import { SlidersVertical } from 'lucide-react';

import { cn } from '@/lib/utils';

const swatch =
    'grid h-8 w-10 cursor-pointer place-items-center rounded-md border border-strong font-read text-[15px]/none ' +
    // Selection is a ring in the box shadow, so the focus outline, further out, stays visible on it.
    'data-checked:shadow-[0_0_0_2px_var(--color-bg-base),0_0_0_4px_var(--color-primary)] ' +
    'focus-visible:outline-offset-[6px]';

export interface SwatchOption {
    value: string;
    label: string;
    /** The accessible name, when the visible label is a short form of it. */
    name?: string;
    /** Any CSS background, a gradient included. Reader colors are not theme tokens. */
    background: string;
    /** The text color, shown on a sample glyph. Leave it out for a swatch without one. */
    color?: string;
}

export interface SwatchPickerProps extends Omit<RadioGroup.Props, 'className'> {
    /** Layout only. */
    className?: string;
    options: readonly SwatchOption[];
    /** Adds a dashed swatch with the value `custom` after the options. */
    customLabel?: string;
}

/** A choice among colors, such as the reader's paper. The caller names it with `aria-label`. */
export function SwatchPicker({ options, customLabel, className, ...props }: SwatchPickerProps) {
    return (
        <RadioGroup className={cn('flex flex-wrap gap-3', className)} {...props}>
            {options.map(option => (
                <label
                    key={option.value}
                    className="flex flex-col items-center gap-1 text-[11px] text-muted"
                >
                    <Radio.Root
                        value={option.value}
                        aria-label={option.name}
                        className={swatch}
                        // Inline because the colors come from the caller, not the theme.
                        style={{ background: option.background, color: option.color }}
                    >
                        {option.color === undefined ? null : (
                            <span aria-hidden lang="ja">
                                あ
                            </span>
                        )}
                    </Radio.Root>
                    {option.label}
                </label>
            ))}
            {customLabel === undefined ? null : (
                <label className="flex flex-col items-center gap-1 text-[11px] text-muted">
                    <Radio.Root value="custom" className={cn(swatch, 'border-dashed bg-base')}>
                        <SlidersVertical aria-hidden className="size-4" />
                    </Radio.Root>
                    {customLabel}
                </label>
            )}
        </RadioGroup>
    );
}
