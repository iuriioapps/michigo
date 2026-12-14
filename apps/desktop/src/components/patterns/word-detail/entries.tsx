import { CornerLeftUp } from 'lucide-react';
import { Fragment, type ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { linkClasses } from '@/components/ui/link';
import { Meta } from '@/components/ui/meta';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { textLang } from '@/lib/lang';
import { cn } from '@/lib/utils';

import { Explained } from './explained';
import { type PitchReading, Readings } from './pitch';

/** A Dictionary headword with its senses, grouped by the Dictionary they come from. */
export interface Headword {
    id: string;
    spelling: string;
    readings: readonly PitchReading[];
    dictionaries: readonly { name: string; senses: readonly string[] }[];
}

/** An entry beside the word: another reading, the same reading, or a longer entry. */
export interface RelatedEntry {
    id: string;
    spelling: string;
    readings: readonly PitchReading[];
    /** A Dictionary name or a JLPT level, shown as Meta text. */
    tag?: string;
    /** The gloss line, Dictionary name included. */
    gloss: string;
}

export interface Kanji {
    character: string;
    strokes: number;
    /** The English meanings, from KANJIDIC2. */
    meanings: readonly string[];
    on: readonly string[];
    /** `current` marks the reading this word uses. */
    kun: readonly { reading: string; okurigana?: string; current?: boolean }[];
}

/** A Sentence with the word as `match` between the text before and after it. */
export interface Example {
    id: string;
    before: string;
    match: string;
    after: string;
    /** How many times this Sentence occurs, shown above 1. */
    count?: number;
    source: string;
}

export type ExamplesScope = 'source' | 'project' | 'everything';

export function Section({ title, children }: { title: ReactNode; children: ReactNode }) {
    return (
        <section className="flex flex-col gap-2">
            <h3 className="text-sec">{title}</h3>
            {children}
        </section>
    );
}

function Spelling({ children }: { children: string }) {
    return (
        <span lang="ja" className="text-base font-semibold whitespace-nowrap text-heading">
            {children}
        </span>
    );
}

export function Headwords({
    headwords,
    onUseSense
}: {
    headwords: readonly Headword[];
    onUseSense: (sense: string) => void;
}) {
    const { t } = useTranslation();

    return headwords.map(headword => (
        <Card key={headword.id} className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
                <Spelling>{headword.spelling}</Spelling>
                <Readings readings={headword.readings} />
            </div>
            {headword.dictionaries.map(dictionary => (
                <Fragment key={dictionary.name}>
                    <Meta lang={textLang(dictionary.name)} className="self-start">
                        {dictionary.name}
                    </Meta>
                    {dictionary.senses.map((text, index) => {
                        const sense = t('patterns.wordDetail.sense', { number: index + 1, text });

                        return (
                            // oxlint-disable-next-line react/no-array-index-key -- senses are numbered by position and may repeat
                            <div key={index} className="flex items-start gap-2">
                                <span lang={textLang(text)} className="min-w-0 flex-1">
                                    {sense}
                                </span>
                                <Button
                                    variant="ghost"
                                    icon={24}
                                    aria-label={t('patterns.wordDetail.useAsTranslation', {
                                        sense
                                    })}
                                    onClick={() => {
                                        onUseSense(text);
                                    }}
                                >
                                    <CornerLeftUp aria-hidden />
                                </Button>
                            </div>
                        );
                    })}
                </Fragment>
            ))}
        </Card>
    ));
}

export function RelatedEntries({
    title,
    entries,
    actionLabel,
    onAction
}: {
    title: string;
    entries: readonly RelatedEntry[];
    /** A button at the end of each entry's first line. */
    actionLabel?: string;
    onAction?: (id: string) => void;
}) {
    return entries.length === 0 ? null : (
        <Section title={title}>
            {entries.map(entry => (
                <Card key={entry.id} className="flex flex-col gap-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                        <Spelling>{entry.spelling}</Spelling>
                        <Readings readings={entry.readings} />
                        {entry.tag === undefined ? null : (
                            <Meta lang={textLang(entry.tag)}>{entry.tag}</Meta>
                        )}
                        {actionLabel === undefined ? null : (
                            <Button
                                size="sm"
                                className="ml-auto"
                                onClick={() => onAction?.(entry.id)}
                            >
                                {actionLabel}
                            </Button>
                        )}
                    </div>
                    <p lang={textLang(entry.gloss)} className="text-[13px]">
                        {entry.gloss}
                    </p>
                </Card>
            ))}
        </Section>
    );
}

const labelClasses = 'w-9 shrink-0 text-[13px] text-muted';

/** The kanji of `word`, each with its readings and meanings, and a note on where they come from. */
export function KanjiCards({ kanji, word }: { kanji: readonly Kanji[]; word: string }) {
    const { t } = useTranslation();

    return kanji.length === 0 ? null : (
        <Section title={t('patterns.wordDetail.kanji')}>
            {kanji.map(item => (
                <Card
                    key={item.character}
                    className="grid grid-cols-[72px_minmax(0,1fr)] items-start gap-x-4 gap-y-1"
                >
                    <div className="row-span-3 flex flex-col items-center gap-1">
                        <span
                            lang="ja"
                            className="size-16 rounded-md border border-base bg-surface text-center text-5xl/16 text-heading"
                        >
                            {item.character}
                        </span>
                        <span className="text-[13px] text-muted">
                            {t('patterns.wordDetail.strokes', { count: item.strokes })}
                        </span>
                    </div>
                    <div className="flex items-start gap-2.5">
                        <Explained
                            trigger={<span className={labelClasses} />}
                            explanation={t('patterns.wordDetail.onExplanation')}
                        >
                            {t('patterns.wordDetail.on')}
                        </Explained>
                        <span className="flex flex-wrap gap-x-3 gap-y-1">
                            {item.on.map(reading => (
                                <Meta key={reading} tone="jp">
                                    {reading}
                                </Meta>
                            ))}
                        </span>
                    </div>
                    <div className="flex items-start gap-2.5">
                        <Explained
                            trigger={<span className={labelClasses} />}
                            explanation={t('patterns.wordDetail.kunExplanation')}
                        >
                            {t('patterns.wordDetail.kun')}
                        </Explained>
                        <span className="flex flex-wrap gap-x-3 gap-y-1">
                            {item.kun.map(({ reading, okurigana, current }, index) => (
                                <Meta
                                    // oxlint-disable-next-line react/no-array-index-key -- a reading repeats with other okurigana
                                    key={index}
                                    tone={current === true ? 'current' : 'jp'}
                                >
                                    {reading}
                                    <span className="text-muted">{okurigana}</span>
                                </Meta>
                            ))}
                        </span>
                    </div>
                    <div className="flex items-start gap-2.5">
                        <span className={labelClasses}>{t('patterns.wordDetail.means')}</span>
                        <ul className="flex list-disc flex-col gap-0.5 pl-4.5 text-[13px]">
                            {item.meanings.map(meaning => (
                                <li key={meaning}>{meaning}</li>
                            ))}
                        </ul>
                    </div>
                </Card>
            ))}
            <p className="-mt-1.5 text-[13px] text-muted">
                <Trans
                    i18nKey="patterns.wordDetail.kanjiNote"
                    values={{ word }}
                    components={{ ja: <span lang="ja" /> }}
                />
            </p>
        </Section>
    );
}

export function Examples({
    examples,
    scope,
    total,
    onScopeChange,
    onOpen,
    onShowAll
}: {
    examples: readonly Example[];
    scope: ExamplesScope;
    /** How many Sentences the scope holds. */
    total: number;
    onScopeChange: (scope: ExamplesScope) => void;
    onOpen: (id: string) => void;
    onShowAll: () => void;
}) {
    const { t } = useTranslation();
    const option = (value: ExamplesScope) => ({
        value,
        label: t(`patterns.wordDetail.scope.${value}`)
    });

    return (
        <section className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sec">{t('patterns.wordDetail.examples')}</h3>
                <SegmentedControl
                    aria-label={t('patterns.wordDetail.examplesScope')}
                    className="ml-auto"
                    options={[option('source'), option('project'), option('everything')]}
                    value={scope}
                    onChange={onScopeChange}
                />
            </div>
            {examples.map(example => (
                <div key={example.id} className="flex items-center gap-2">
                    <p lang="ja" className="min-w-0 flex-1 text-base text-heading">
                        {example.before}
                        <b className="font-semibold">{example.match}</b>
                        {example.after}
                    </p>
                    {example.count !== undefined && example.count > 1 ? (
                        <Meta>{t('patterns.wordDetail.times', { count: example.count })}</Meta>
                    ) : null}
                    <button
                        type="button"
                        lang={textLang(example.source)}
                        className={cn(linkClasses({ size: 'sm' }), 'min-h-6 whitespace-nowrap')}
                        onClick={() => {
                            onOpen(example.id);
                        }}
                    >
                        {example.source}
                    </button>
                </div>
            ))}
            {total > examples.length ? (
                <Button size="sm" className="self-start" onClick={onShowAll}>
                    {t('patterns.wordDetail.showAll', { count: total })}
                </Button>
            ) : null}
        </section>
    );
}
