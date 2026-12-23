import type { ComponentProps, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { Breadcrumb } from '@/components/ui/breadcrumb';
import { Meta } from '@/components/ui/meta';
import { cn } from '@/lib/utils';

// The Reader's tabs sit close under the title.
const densities = {
    default: { header: 'pb-5', title: '' },
    reader: { header: 'pb-3', title: 'gap-1.5' }
} as const;

export interface PageHeaderProps extends Omit<ComponentProps<'header'>, 'title' | 'children'> {
    /** Text, or a catalog sentence whose Japanese part carries its own `lang`. */
    title: ReactNode;
    /** `ja` for a Japanese title, such as `textLang()` of a Project name. */
    titleLang?: string | undefined;
    description?: ReactNode;
    /** The levels above the page, links first; the caller sets `lang` on Japanese ones. */
    breadcrumb?: readonly ReactNode[];
    /** A kind beside the title, such as a Source kind. */
    meta?: ReactNode;
    density?: keyof typeof densities;
    /** The coverage meter, between the title and the buttons. */
    meter?: ReactNode;
    /** The Reading options and Source menu buttons, drawn as a pair. */
    readingOptions?: ReactNode;
    sourceMenu?: ReactNode;
    actions?: ReactNode;
}

/**
 * The title block of a page. Its top padding clears the macOS window controls, and that band
 * drags the window; the band holds no control, so nothing in it needs `titlebar-no-drag`.
 */
export function PageHeader({
    title,
    titleLang,
    description,
    breadcrumb,
    meta,
    density = 'default',
    meter,
    readingOptions,
    sourceMenu,
    actions,
    className,
    ...props
}: PageHeaderProps) {
    const { t } = useTranslation();
    const styles = densities[density];

    return (
        <header
            className={cn(
                // Wraps in a narrow window, so the meter and buttons move under the title instead of squeezing it.
                'relative flex flex-wrap items-start gap-x-6 gap-y-3 px-8 pt-(--titlebar-inset)',
                styles.header,
                className
            )}
            {...props}
        >
            <div className="titlebar-drag absolute inset-x-0 top-0 h-(--titlebar-inset)" />
            <div className={cn('flex min-w-60 flex-1 flex-col', styles.title)}>
                {breadcrumb === undefined ? null : (
                    <Breadcrumb aria-label={t('patterns.pageHeader.breadcrumb')}>
                        {breadcrumb}
                    </Breadcrumb>
                )}
                <div className="flex items-center gap-2">
                    {/* The padding keeps truncate from cutting the tail of a "j", below and at the start. */}
                    <h1 lang={titleLang} className="-mb-1 -ml-1 min-w-0 truncate pb-1 pl-1">
                        {title}
                    </h1>
                    {meta === undefined ? null : <Meta>{meta}</Meta>}
                </div>
                {description === undefined ? null : (
                    <p className="mt-1 text-muted">{description}</p>
                )}
            </div>
            {/* ml-auto keeps the trailing parts on the right when they wrap under the title. */}
            {meter === undefined ? null : <div className="ml-auto shrink-0 self-end">{meter}</div>}
            {actions === undefined ? null : (
                <div className="ml-auto flex shrink-0 items-center gap-2 self-end">{actions}</div>
            )}
            {readingOptions === undefined && sourceMenu === undefined ? null : (
                <div className="mb-2.5 flex shrink-0 items-center gap-1 self-end">
                    {readingOptions}
                    {sourceMenu}
                </div>
            )}
        </header>
    );
}
