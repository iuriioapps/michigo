import type { Menu as BaseMenu } from '@base-ui/react/menu';
import { ChevronDown } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';

import { cn } from '@/lib/utils';

import { Button, type ButtonSize } from './button';
import * as Menu from './menu';

const variants = {
    default: '-ml-px',
    // Two filled halves keep a 1 px gap instead of a shared border.
    primary: 'ml-px'
} as const;

// The menu half is the icon button's height with 8 px sides: 34 px wide.
const icons = { md: 32, sm: 28 } as const;

export type SplitButtonVariant = keyof typeof variants;

export interface SplitButtonProps
    extends
        ComponentProps<'button'>,
        Pick<BaseMenu.Root.Props, 'open' | 'defaultOpen' | 'onOpenChange'> {
    variant?: SplitButtonVariant;
    size?: ButtonSize;
    /** The accessible name of the menu half, from the catalog. */
    menuLabel: string;
    /** The options: a `<Menu.Popup>` with its items. */
    menu: ReactNode;
}

/** An action and a Menu of its options. The rest of the props go to the action half. */
export function SplitButton({
    variant = 'default',
    size = 'md',
    menuLabel,
    menu,
    open,
    defaultOpen,
    onOpenChange,
    disabled,
    className,
    ...props
}: SplitButtonProps) {
    return (
        // A focused half rises above its neighbor, so the whole ring shows.
        <span className={cn('inline-flex *:focus-visible:z-10', className)}>
            <Button
                variant={variant}
                size={size}
                disabled={disabled}
                className="rounded-r-none"
                {...props}
            />
            <Menu.Root open={open} defaultOpen={defaultOpen} onOpenChange={onOpenChange}>
                <Menu.Trigger
                    disabled={disabled}
                    render={
                        <Button
                            variant={variant}
                            icon={icons[size]}
                            aria-label={menuLabel}
                            className={cn('w-auto rounded-l-none px-2', variants[variant])}
                        />
                    }
                >
                    <ChevronDown aria-hidden />
                </Menu.Trigger>
                {menu}
            </Menu.Root>
        </span>
    );
}
