import { useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { cardClasses } from '@/components/ui/card';
import { Meta } from '@/components/ui/meta';
import { textLang } from '@/lib/lang';
import { cn } from '@/lib/utils';

export interface GrammarExample {
    id: string;
    /** The Sentence around the pattern, which `match` marks. */
    before: string;
    match: string;
    after: string;
    /** The Source the Sentence comes from. */
    source: string;
}

export interface GrammarListPattern {
    id: string;
    /** The pattern as the learner reads it, such as 〜てしまう. */
    pattern: string;
    meaning: string;
    /** Times it occurs in the Scope. */
    count: number;
    known: boolean;
    /** A few Sentences that use it; an unknown pattern shows them all, a Known one the first. */
    examples: readonly GrammarExample[];
}

export interface GrammarListProps {
    patterns: readonly GrammarListPattern[];
    /** The Scope picker of a Project, beside the Unknown heading; a Source has none. */
    scope?: ReactNode;
    onKnownChange: (id: string, known: boolean) => void;
    /** Offers Show all for a pattern with more Sentences than it shows; a Source's tab has none. */
    onShowAll?: (id: string) => void;
    /** Names the Source of each Sentence, which a Source's own tab leaves out. */
    showSource?: boolean;
    className?: string;
}

// The double amber line the reader draws under a Grammar Pattern.
const patternMark =
    'underline decoration-double decoration-(--color-warning-line) decoration-1 underline-offset-[6px] ' +
    '[text-decoration-skip-ink:none]';

function Section({
    heading,
    count,
    action,
    children
}: {
    heading: string;
    count: number;
    action?: ReactNode;
    children: ReactNode;
}) {
    const { t } = useTranslation();
    const headingId = useId();

    return (
        <section aria-labelledby={headingId} className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
                <h2 id={headingId}>{heading}</h2>
                <Meta>{t('patterns.grammarList.number', { value: count })}</Meta>
                {action === undefined ? null : <div className="ml-auto">{action}</div>}
            </div>
            {children}
        </section>
    );
}

function PatternHead({
    item,
    onKnownChange
}: {
    item: GrammarListPattern;
    onKnownChange: GrammarListProps['onKnownChange'];
}) {
    const { t } = useTranslation();
    const nameId = useId();

    return (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span id={nameId} lang="ja" className="font-semibold text-heading">
                {item.pattern}
            </span>
            <span className="min-w-0 flex-1">{item.meaning}</span>
            <Meta>{t('patterns.grammarList.times', { count: item.count })}</Meta>
            {/* Every row has the same button, so the pattern describes which one it is. */}
            <Button
                size="sm"
                aria-describedby={nameId}
                onClick={() => onKnownChange(item.id, !item.known)}
            >
                {item.known
                    ? t('patterns.grammarList.markUnknown')
                    : t('patterns.grammarList.markKnown')}
            </Button>
        </div>
    );
}

function Examples({
    examples,
    showSource
}: {
    examples: readonly GrammarExample[];
    showSource: boolean;
}) {
    return (
        <ul className="flex flex-col">
            {examples.map(example => (
                <li key={example.id} className="flex items-baseline gap-3 py-1 text-[15px]">
                    <span lang="ja" className="min-w-0 flex-1">
                        {example.before}
                        <span className={patternMark}>{example.match}</span>
                        {example.after}
                    </span>
                    {showSource ? (
                        <span
                            lang={textLang(example.source)}
                            className="shrink-0 text-[13px] text-muted"
                        >
                            {example.source}
                        </span>
                    ) : null}
                </li>
            ))}
        </ul>
    );
}

/**
 * The Grammar Patterns of a Scope: the unknown ones with a few Sentences each, then the Known
 * ones with one. Controlled: the feature keeps the Known values.
 */
export function GrammarList({
    patterns,
    scope,
    onKnownChange,
    onShowAll,
    showSource = true,
    className
}: GrammarListProps) {
    const { t } = useTranslation();
    const unknown = patterns.filter(item => !item.known);
    const known = patterns.filter(item => item.known);

    return (
        <div className={cn('flex flex-col gap-6', className)}>
            <Section
                heading={t('patterns.grammarList.unknown')}
                count={unknown.length}
                action={scope}
            >
                {unknown.length === 0 ? (
                    <p className="text-[13px] text-muted">
                        {t('patterns.grammarList.noneUnknown')}
                    </p>
                ) : (
                    <ul className="flex flex-col gap-3">
                        {unknown.map(item => (
                            <li key={item.id} className={cn(cardClasses(), 'flex flex-col gap-2')}>
                                <PatternHead item={item} onKnownChange={onKnownChange} />
                                <Examples examples={item.examples} showSource={showSource} />
                                {onShowAll !== undefined && item.count > item.examples.length ? (
                                    <Button
                                        size="sm"
                                        className="self-start"
                                        onClick={() => onShowAll(item.id)}
                                    >
                                        {t('patterns.grammarList.showAll', { count: item.count })}
                                    </Button>
                                ) : null}
                            </li>
                        ))}
                    </ul>
                )}
            </Section>
            {known.length === 0 ? null : (
                <Section heading={t('patterns.grammarList.known')} count={known.length}>
                    <ul className="flex flex-col gap-3">
                        {known.map(item => (
                            <li key={item.id} className={cn(cardClasses(), 'flex flex-col gap-2')}>
                                <PatternHead item={item} onKnownChange={onKnownChange} />
                                <Examples
                                    examples={item.examples.slice(0, 1)}
                                    showSource={showSource}
                                />
                            </li>
                        ))}
                    </ul>
                </Section>
            )}
        </div>
    );
}
