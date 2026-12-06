import { Radio as BaseRadio } from '@base-ui/react/radio';
import { RadioGroup as BaseRadioGroup } from '@base-ui/react/radio-group';

import { cn } from '@/lib/utils';

// The ::after grows the 16 px circle to a 24 px target; its inset counts from inside the 1 px border.
const base =
    'relative grid size-4 shrink-0 cursor-pointer place-items-center rounded-full border border-input bg-card ' +
    'transition-colors duration-fast ease-default after:absolute after:-inset-[5px] after:rounded-full ' +
    'hover:border-body data-checked:border-primary data-checked:bg-primary ' +
    'hover:data-checked:border-primary-hover data-disabled:cursor-not-allowed data-disabled:opacity-55';

export interface RadioGroupProps extends Omit<BaseRadioGroup.Props, 'className'> {
    className?: string;
}

/** Holds the Radios of one choice. It needs a label: an `aria-label` or `aria-labelledby`. */
export function RadioGroup({ className, ...props }: RadioGroupProps) {
    return <BaseRadioGroup className={cn('flex flex-col gap-1.5', className)} {...props} />;
}

export interface RadioProps extends Omit<BaseRadio.Root.Props, 'className'> {
    className?: string;
}

/** One option of a RadioGroup. It needs a label: an `aria-label` or a wrapping `<label>`. */
export function Radio({ className, ...props }: RadioProps) {
    return (
        <BaseRadio.Root className={cn(base, className)} {...props}>
            <BaseRadio.Indicator className="size-1.5 rounded-full bg-knob" />
        </BaseRadio.Root>
    );
}
