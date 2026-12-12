import { Check, CircleAlert, Info, TriangleAlert, type LucideIcon } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';

import { cn } from '@/lib/utils';

const tones = {
    neutral: 'border-base bg-surface text-body',
    info: 'border-transparent bg-accent text-accent',
    warn: 'border-transparent bg-warning text-warning',
    error: 'border-transparent bg-error text-error',
    success: 'border-transparent bg-success text-success'
} as const;

const icons: Record<keyof typeof tones, LucideIcon> = {
    neutral: Info,
    info: Info,
    warn: TriangleAlert,
    error: CircleAlert,
    success: Check
};

export type BannerTone = keyof typeof tones;

export interface BannerProps extends Omit<ComponentProps<'div'>, 'title'> {
    tone?: BannerTone;
    /** A bold first line above the text: the titled layout. */
    title?: ReactNode;
    /** A button at the end of the banner. */
    action?: ReactNode;
    /** Replaces the icon of the tone, such as Download for an update. */
    icon?: LucideIcon;
}

/** A message that stays in the page until its cause is gone. */
export function Banner({
    tone = 'neutral',
    title,
    action,
    icon,
    className,
    children,
    ...props
}: BannerProps) {
    const Icon = icon ?? icons[tone];

    return (
        <div
            className={cn(
                'flex rounded-md border text-[13px]',
                title === undefined
                    ? 'items-center gap-2 px-3 py-2'
                    : 'items-start gap-3 px-4 py-3',
                tones[tone],
                className
            )}
            {...props}
        >
            <Icon aria-hidden className={title === undefined ? undefined : 'mt-0.5'} />
            {title === undefined ? (
                <div className="min-w-0 flex-1">{children}</div>
            ) : (
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <b className="text-[14px] font-semibold">{title}</b>
                    <div>{children}</div>
                </div>
            )}
            {action}
        </div>
    );
}
