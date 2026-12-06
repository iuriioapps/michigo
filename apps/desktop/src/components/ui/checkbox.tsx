import { Checkbox as BaseCheckbox } from '@base-ui/react/checkbox';
import { Check, Minus } from 'lucide-react';

import { cn } from '@/lib/utils';

// The ::after grows the 16 px box to a 24 px target; its inset counts from inside the 1 px border.
const base =
    'relative grid size-4 shrink-0 cursor-pointer place-items-center rounded-sm border border-input bg-card ' +
    'text-on-accent transition-colors duration-fast ease-default after:absolute after:-inset-[5px] ' +
    'hover:border-body data-checked:border-primary data-checked:bg-primary ' +
    'data-indeterminate:border-primary data-indeterminate:bg-primary ' +
    'hover:data-checked:border-primary-hover hover:data-indeterminate:border-primary-hover ' +
    'data-disabled:cursor-not-allowed data-disabled:opacity-55';

export interface CheckboxProps extends Omit<BaseCheckbox.Root.Props, 'className'> {
    className?: string;
}

/** A checkbox drawn by Michigo. It needs a label: an `aria-label` or a wrapping `<label>`. */
export function Checkbox({ className, ...props }: CheckboxProps) {
    return (
        <BaseCheckbox.Root className={cn(base, className)} {...props}>
            <BaseCheckbox.Indicator
                render={(indicatorProps, state) => (
                    <span {...indicatorProps}>
                        {state.indeterminate ? (
                            <Minus aria-hidden className="size-3" strokeWidth={3} />
                        ) : (
                            <Check aria-hidden className="size-3" strokeWidth={3} />
                        )}
                    </span>
                )}
            />
        </BaseCheckbox.Root>
    );
}
