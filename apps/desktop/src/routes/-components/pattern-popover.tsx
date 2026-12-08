import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { linkClasses } from '@/components/ui/link';
import { Meta } from '@/components/ui/meta';
import type { FakePattern } from '@/fake/grammar';

/** What the reader's Grammar Pattern popover shows: the pattern, its meaning and its counts. */
export function PatternPopover({
    pattern,
    inSource,
    projectId,
    known,
    onKnownChange
}: {
    pattern: FakePattern;
    /** Times it occurs in this Source. */
    inSource: number;
    projectId: string;
    known: boolean;
    onKnownChange: (known: boolean) => void;
}) {
    const { t } = useTranslation();

    return (
        <>
            <div className="flex items-baseline gap-2">
                <span lang="ja" className="font-medium text-heading">
                    {pattern.pattern}
                </span>
                <Meta>{t('reader.pattern.kind')}</Meta>
            </div>
            <span className="text-[13px]">{pattern.meaning}</span>
            <span className="text-[13px] text-muted">
                {t('reader.pattern.counts', { count: inSource, project: pattern.occurrences })}
            </span>
            <div className="flex items-center gap-2">
                <Button
                    size="sm"
                    onClick={() => {
                        onKnownChange(!known);
                    }}
                >
                    {known ? t('reader.pattern.markUnknown') : t('reader.pattern.markKnown')}
                </Button>
                <Link
                    to="/projects/$projectId/grammar"
                    params={{ projectId }}
                    className={`${linkClasses({ size: 'sm' })} ml-auto`}
                >
                    {t('reader.pattern.showInGrammar')}
                </Link>
            </div>
        </>
    );
}
