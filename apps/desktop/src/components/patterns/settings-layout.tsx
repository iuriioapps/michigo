import { Field as BaseField } from '@base-ui/react/field';
import { Fieldset as BaseFieldset } from '@base-ui/react/fieldset';
import { type ComponentProps, type ReactNode, useId } from 'react';

import { cn } from '@/lib/utils';

const widths = {
    narrow: 'max-w-180',
    /** For the tables of Reference data, Audio Sources and Anki. */
    full: ''
} as const;

const gaps = {
    12: 'gap-3',
    16: 'gap-4'
} as const;

export type SettingsLayoutWidth = keyof typeof widths;
export type SettingsLayoutGap = keyof typeof gaps;

export interface SettingsLayoutProps extends ComponentProps<'div'> {
    /** The Section nav, with the caller's router links. Left out on a Project's Settings tab. */
    nav?: ReactNode;
    width?: SettingsLayoutWidth;
    /** The space between groups: 16 on Audio Sources and Anki. */
    gap?: SettingsLayoutGap;
}

/** The Section nav on the left and the groups of the current section on the right, or below it where they have no room. */
export function SettingsLayout({
    nav,
    width = 'narrow',
    gap = 12,
    className,
    children,
    ...props
}: SettingsLayoutProps) {
    return (
        <div className={cn('flex flex-wrap content-start gap-8', className)} {...props}>
            {nav === undefined ? null : <div className="w-50 flex-none">{nav}</div>}
            <div
                className={cn(
                    'flex min-w-[min(100%,20rem)] flex-1 flex-col',
                    widths[width],
                    gaps[gap]
                )}
            >
                {children}
            </div>
        </div>
    );
}

export interface SettingsGroupProps extends ComponentProps<'section'> {
    heading: ReactNode;
    /** A button beside the heading, such as Update from Anki. */
    action?: ReactNode;
}

/**
 * A heading and its rows, set off from the group above by a rule instead of a card.
 * A Field-based form (Anki, Audio, Backup) goes in as a plain child.
 */
export function SettingsGroup({
    heading,
    action,
    className,
    children,
    ...props
}: SettingsGroupProps) {
    return (
        <section
            className={cn(
                'flex flex-col gap-2 border-t border-base py-4 first:border-t-0 first:pt-1',
                className
            )}
            {...props}
        >
            {action === undefined ? (
                <h2>{heading}</h2>
            ) : (
                <div className="flex flex-wrap items-center gap-2">
                    <h2 className="flex-1">{heading}</h2>
                    {action}
                </div>
            )}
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
     * RadioGroup, Number stepper, Select) by itself. Any other control takes the function form and
     * spreads the ids it needs; a button that opens something keeps its own name and takes
     * only `aria-describedby`.
     */
    control?: ReactNode | ((aria: SettingRowAria) => ReactNode);
    /** Content under the label, such as a RadioGroup of long options. */
    children?: ReactNode;
    /**
     * Labels the row as a fieldset with a legend, for a RadioGroup in `children` or a control
     * that opens a popover of controls. A Field label would name every Radio or popover control
     * after the row; a fieldset names the group and leaves each control its own name.
     */
    fieldset?: boolean;
    className?: string;
}

const rowClasses = 'flex flex-col gap-1.5';
const labelClasses = 'font-semibold text-heading';
const descriptionClasses = 'text-sm text-muted';

/** A label and a description on the left, the control on the right. */
export function SettingRow({
    label,
    description,
    control,
    children,
    fieldset,
    className,
    ...props
}: SettingRowProps) {
    const labelId = useId();
    const descriptionId = useId();
    const aria: SettingRowAria = {
        'aria-labelledby': labelId,
        'aria-describedby': description === undefined ? undefined : descriptionId
    };

    const body = (
        <>
            <div className={cn('flex items-center gap-4', control === undefined ? '' : 'min-h-10')}>
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    {fieldset ? (
                        <BaseFieldset.Legend id={labelId} className={labelClasses}>
                            {label}
                        </BaseFieldset.Legend>
                    ) : (
                        <BaseField.Label id={labelId} className={labelClasses}>
                            {label}
                        </BaseField.Label>
                    )}
                    {description === undefined ? null : fieldset ? (
                        <p id={descriptionId} className={descriptionClasses}>
                            {description}
                        </p>
                    ) : (
                        <BaseField.Description id={descriptionId} className={descriptionClasses}>
                            {description}
                        </BaseField.Description>
                    )}
                </div>
                {typeof control === 'function' ? control(aria) : control}
            </div>
            {children}
        </>
    );

    return fieldset ? (
        <BaseFieldset.Root
            className={cn(rowClasses, className)}
            disabled={props.disabled}
            aria-describedby={aria['aria-describedby']}
        >
            {body}
        </BaseFieldset.Root>
    ) : (
        <BaseField.Root className={cn(rowClasses, className)} {...props}>
            {body}
        </BaseField.Root>
    );
}
