import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

const base =
    'inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-md border font-medium ' +
    'whitespace-nowrap transition-colors select-none ' +
    'disabled:cursor-not-allowed disabled:opacity-55 aria-disabled:cursor-not-allowed aria-disabled:opacity-55 ' +
    '[&_svg]:pointer-events-none';

// The open state is Base UI's `data-popup-open` on the trigger of a Menu, Popover or Select.
const variants = {
    'default':
        'border-strong bg-card text-heading not-aria-disabled:hover:bg-muted ' +
        'not-aria-disabled:active:bg-border data-popup-open:bg-muted',
    'primary':
        'border-transparent bg-primary text-on-accent not-aria-disabled:hover:bg-primary-hover ' +
        'not-aria-disabled:active:bg-primary-active ' +
        'data-popup-open:bg-primary-active',
    'ghost':
        'border-transparent bg-transparent text-muted not-aria-disabled:hover:bg-muted ' +
        'not-aria-disabled:hover:text-heading ' +
        'data-popup-open:bg-muted data-popup-open:text-heading',
    // An aria-disabled button stays still on hover, as a disabled one does.
    'danger':
        'border-strong bg-card text-danger not-aria-disabled:hover:border-error ' +
        'not-aria-disabled:hover:bg-error not-aria-disabled:active:bg-error',
    // Quiet until hovered, for a row of actions on a tinted bar; a disabled one stays still.
    'quiet':
        'border-transparent bg-transparent text-heading not-disabled:not-aria-disabled:hover:border-base ' +
        'not-disabled:not-aria-disabled:hover:bg-base not-disabled:not-aria-disabled:active:bg-border ' +
        'data-popup-open:border-base data-popup-open:bg-base',
    'quiet-danger':
        'border-transparent bg-transparent text-danger not-disabled:not-aria-disabled:hover:border-base ' +
        'not-disabled:not-aria-disabled:hover:bg-error'
} as const;

const sizes = {
    md: 'h-8 px-3',
    sm: 'h-7 px-3 text-[13px]'
} as const;

// Square icon buttons: 24 inside a 32 px row, 28 by default and for play, 32 in a page header.
// Icons are 16 px from the `.lucide` rule; only the 24 px button sets its own.
const icons = {
    24: 'size-6 [&_svg]:size-3.5',
    28: 'size-7',
    32: 'size-8'
} as const;

export type ButtonVariant = keyof typeof variants;
export type ButtonSize = keyof typeof sizes;
export type ButtonIcon = keyof typeof icons;

export interface ButtonOptions {
    variant?: ButtonVariant;
    size?: ButtonSize;
    /** A square button that holds only an icon; it needs an `aria-label`. Replaces `size`. */
    icon?: ButtonIcon;
}

/**
 * The class string on its own, for anything that looks like a button but is another
 * element, most often a router `<Link>`.
 */
export function buttonClasses({
    variant = 'default',
    size = 'md',
    icon
}: ButtonOptions = {}): string {
    return cn(base, variants[variant], icon === undefined ? sizes[size] : icons[icon]);
}

/** A button. A count goes inside it as a `<Badge>`, which turns muted while the button is disabled. */
export function Button({
    variant,
    size,
    icon,
    className,
    type = 'button',
    ...props
}: ComponentProps<'button'> & ButtonOptions) {
    return (
        <button
            // oxlint-disable-next-line react/button-has-type -- defaults to "button" above; a caller passes "submit" on purpose
            type={type}
            className={cn(buttonClasses({ variant, size, icon }), className)}
            {...props}
        />
    );
}
