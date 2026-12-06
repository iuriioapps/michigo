import { Switch as BaseSwitch } from '@base-ui/react/switch';

import { cn } from '@/lib/utils';

// The ::after grows the 16 px tall track to a 24 px target. Block-level like Checkbox:
// inline-flex sits on the text baseline, about 1 px above the middle of a table cell.
const base =
    'relative flex h-4 w-7 shrink-0 cursor-pointer rounded-full bg-border-strong p-0.5 ' +
    'transition-colors duration-fast ease-default after:absolute after:-inset-1 ' +
    'data-checked:bg-primary data-disabled:cursor-not-allowed data-disabled:opacity-55';

export interface SwitchProps extends Omit<BaseSwitch.Root.Props, 'className'> {
    className?: string;
}

/** An on/off switch. It needs a label: an `aria-label` or a wrapping `<label>`. */
export function Switch({ className, ...props }: SwitchProps) {
    return (
        <BaseSwitch.Root className={cn(base, className)} {...props}>
            <BaseSwitch.Thumb className="size-3 rounded-full bg-knob shadow-sm transition-transform duration-fast ease-default data-checked:translate-x-3" />
        </BaseSwitch.Root>
    );
}
