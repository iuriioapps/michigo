import { Field as BaseField } from '@base-ui/react/field';
import { CircleAlert } from 'lucide-react';
import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

export interface FieldProps extends Omit<BaseField.Root.Props, 'className'> {
    label: ReactNode;
    description?: ReactNode;
    /** Marks the field invalid and shows this message under the control. */
    error?: ReactNode;
    className?: string;
}

/**
 * A label above one control, with an optional description and error under it.
 *
 * Base UI links all three to the control (an Input, a Textarea or a Base UI control) by id.
 */
export function Field({ label, description, error, className, children, ...props }: FieldProps) {
    return (
        <BaseField.Root
            invalid={error !== undefined}
            className={cn('flex flex-col gap-1', className)}
            {...props}
        >
            <BaseField.Label className="text-[13px] font-medium text-heading">
                {label}
            </BaseField.Label>
            {children}
            {description === undefined ? null : (
                <BaseField.Description className="text-xs text-muted">
                    {description}
                </BaseField.Description>
            )}
            {error === undefined ? null : (
                <BaseField.Error
                    match
                    className="inline-flex items-center gap-1 text-xs text-error"
                >
                    <CircleAlert aria-hidden className="size-3 shrink-0" />
                    {error}
                </BaseField.Error>
            )}
        </BaseField.Root>
    );
}
