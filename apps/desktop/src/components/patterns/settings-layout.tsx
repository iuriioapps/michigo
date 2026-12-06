import { Field as BaseField } from '@base-ui/react/field';
import { type ComponentProps, type ReactNode, useId } from 'react';

import { cn } from '@/lib/utils';

export interface SettingsLayoutProps extends ComponentProps<'div'> {
    /** The Section nav, with the caller's router links. Left out on a Project's Settings tab. */
    nav?: ReactNode;
}

/** The Section nav on the left and the groups of the current section on the right. */
export function SettingsLayout({ nav, className, children, ...props }: SettingsLayoutProps) {
    return (
        <div className={cn('flex gap-8', className)} {...props}>
            {nav === undefined ? null : <div className="w-50 flex-none">{nav}</div>}
            <div className="flex max-w-180 min-w-0 flex-1 flex-col gap-3">{children}</div>
        </div>
    );
}

export interface SettingsGroupProps extends ComponentProps<'section'> {
    heading: ReactNode;
}

/**
 * A heading and its rows, set off from the group above by a rule instead of a card.
 * A Field-based form (Anki, Audio, Backup) goes in as a plain child.
 */
export function SettingsGroup({ heading, className, children, ...props }: SettingsGroupProps) {
    return (
        <section
            className={cn(
                'flex flex-col gap-2 border-t border-base py-4 first:border-t-0 first:pt-1',
                className
            )}
            {...props}
        >
            <h2>{heading}</h2>
            {children}
        </section>
    );
}

/** The ids that name and describe a control that is not a Base UI control. */
export interface SettingRowAria {
    'aria-labelledby': string;
    'aria-describedby'?: string;
}

export interface SettingRowProps extends Omit<BaseField.Root.Props, 'className' | 'children'> {
    label: ReactNode;
    description?: ReactNode;
    /**
     * The control on the right. Base UI Field links a Base UI control (Switch, Input, Checkbox,
     * RadioGroup, Number stepper) by itself. Any other control takes the function form and
     * spreads the ids it needs; a button that opens something keeps its own name and takes
     * only `aria-describedby`.
     */
    control?: ReactNode | ((aria: SettingRowAria) => ReactNode);
    /** Content under the label, such as a RadioGroup of long options. */
    children?: ReactNode;
    className?: string;
}

/** A label and a description on the left, the control on the right. */
export function SettingRow({
    label,
    description,
    control,
    children,
    className,
    ...props
}: SettingRowProps) {
    const labelId = useId();
    const descriptionId = useId();
    const aria: SettingRowAria = {
        'aria-labelledby': labelId,
        'aria-describedby': description === undefined ? undefined : descriptionId
    };

    return (
        <BaseField.Root className={cn('flex flex-col gap-1.5', className)} {...props}>
            <div className={cn('flex items-center gap-4', control === undefined ? '' : 'min-h-10')}>
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <BaseField.Label id={labelId} className="font-semibold text-heading">
                        {label}
                    </BaseField.Label>
                    {description === undefined ? null : (
                        <BaseField.Description
                            id={descriptionId}
                            className="text-[13px] text-muted"
                        >
                            {description}
                        </BaseField.Description>
                    )}
                </div>
                {typeof control === 'function' ? control(aria) : control}
            </div>
            {children}
        </BaseField.Root>
    );
}
