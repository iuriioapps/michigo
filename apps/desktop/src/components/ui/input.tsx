import { Input as BaseInput } from '@base-ui/react/input';
import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

// Shared with Textarea. Field sets `aria-invalid` on the control, or a caller sets it directly.
const base =
    'min-w-0 rounded-md border border-input bg-card text-heading transition-colors duration-fast ease-default ' +
    'placeholder:text-muted hover:border-body focus-visible:outline-offset-[-1px] aria-invalid:border-error ' +
    'disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-55';

const sizes = {
    md: 'h-8 px-3',
    sm: 'h-7 px-2 text-[13px]'
} as const;

const tones = {
    default: '',
    code: 'font-mono text-xs'
} as const;

export type InputSize = keyof typeof sizes;
export type InputTone = keyof typeof tones;

export interface InputProps extends Omit<BaseInput.Props, 'size' | 'className'> {
    size?: InputSize;
    tone?: InputTone;
    className?: string;
}

/** A one-line text field. Inside a `<Field>` it takes the label, description and error. */
export function Input({ size = 'md', tone = 'default', className, ...props }: InputProps) {
    return <BaseInput className={cn(base, sizes[size], tones[tone], className)} {...props} />;
}

/** A multi-line text field with the states of Input; `rows` sets its height. */
export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
    // Base UI renders its Field control as the textarea, so Field links it as it links Input.
    return (
        <BaseInput
            render={
                <textarea
                    className={cn(base, 'resize-none px-3 py-2 leading-[1.6]', className)}
                    {...props}
                />
            }
        />
    );
}
