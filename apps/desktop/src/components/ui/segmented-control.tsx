import { type ComponentProps, type ReactNode, useId } from 'react';

import { cn, type AccessibleName } from '@/lib/utils';

export interface SegmentedOption<T extends string> {
    value: T;
    label: ReactNode;
    /** A count after the label, formatted by the caller. */
    count?: ReactNode;
}

export type SegmentedControlProps<T extends string> = Omit<
    ComponentProps<'fieldset'>,
    'onChange' | 'defaultValue' | 'name' | 'form' | 'aria-label' | 'aria-labelledby'
> &
    AccessibleName & {
        options: readonly SegmentedOption<T>[];
        value?: T;
        defaultValue?: T;
        onChange?: (value: T) => void;
    };

const track = 'inline-flex gap-0.5 rounded-md bg-muted p-0.5 dark:bg-base';

const item =
    'group inline-flex h-6 cursor-pointer items-center rounded-sm px-3 text-[13px] font-medium ' +
    'whitespace-nowrap text-muted transition-colors duration-fast ease-default hover:text-heading ' +
    'has-checked:bg-base has-checked:text-heading has-checked:shadow-sm has-checked:ring-1 has-checked:ring-base ' +
    'dark:has-checked:bg-muted ' +
    'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus';

/**
 * One choice out of a few, as a row of pills. It needs an `aria-label`.
 *
 * Real radio inputs behind their labels, not Base UI Toggle Group: a Toggle Group is
 * a group of `aria-pressed` buttons whose arrow keys only move focus and whose
 * pressed item unpresses on a click. A radio group needs `aria-checked`, arrow keys
 * that select, and Tab landing on the checked item, which native radios give with no
 * library, where Base UI Radio Group would add only a second way to the same result.
 */
export function SegmentedControl<T extends string>({
    options,
    value,
    defaultValue,
    onChange,
    className,
    ...props
}: SegmentedControlProps<T>) {
    const name = useId();

    return (
        // A fieldset reads as a group; the role says it holds one choice, as the canvas does.
        <fieldset role="radiogroup" className={cn(track, className)} {...props}>
            {options.map(option => (
                <label key={option.value} className={item}>
                    <input
                        type="radio"
                        name={name}
                        value={option.value}
                        {...(value === undefined
                            ? { defaultChecked: option.value === defaultValue }
                            : { checked: option.value === value })}
                        onChange={() => onChange?.(option.value)}
                        className="sr-only"
                    />
                    {option.label}
                    {option.count === undefined ? null : (
                        <b className="ml-2 font-medium text-muted tabular-nums group-has-checked:text-body">
                            {option.count}
                        </b>
                    )}
                </label>
            ))}
        </fieldset>
    );
}
