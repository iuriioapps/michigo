import { useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { linkClasses } from '@/components/ui/link';
import { Meta } from '@/components/ui/meta';
import * as Popover from '@/components/ui/popover';
import { Separator } from '@/components/ui/separator';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeaderCell,
    TableRow
} from '@/components/ui/table';

/** A Source, or a Project with its number of Sources and how its Coverage is counted. */
export type CoverageScope =
    | { kind: 'source' }
    | { kind: 'project'; sources: number; average: boolean };

export interface JlptLevelRow {
    /** 5 is N5; `null` is the row of words with no level. */
    level: 1 | 2 | 3 | 4 | 5 | null;
    words: number;
    known: number;
}

export interface CoverageMeterProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    scope: CoverageScope;
    /** Percent of the counted Occurrences whose word is Known. */
    coverage: number;
    knownWords: number;
    totalWords: number;
    /** The Unrecognized pieces among the unknown words. */
    unrecognized?: number | undefined;
    /** The Coverage target in percent, and where the nearest set value comes from. */
    target: number;
    targetSetOn: 'global' | 'project';
    /** Gap words still unknown on the way to the target. */
    wordsLeft: number;
    /** One row per level; left out while the JLPT setting is off or no list is active. */
    jlpt?: readonly JlptLevelRow[];
    /** Left out where no list can show them. */
    onShowGapWords?: (() => void) | undefined;
    onChangeTarget: () => void;
}

const share = (part: number, whole: number) => (whole === 0 ? 0 : (part / whole) * 100);

const statKeys = {
    cov: 'bg-meter-cov',
    known: 'bg-meter-known',
    goal: 'bg-meter-goal'
} as const;

const ringValues = {
    cov: 'stroke-meter-cov',
    known: 'stroke-meter-known',
    goal: 'stroke-meter-goal'
} as const;

type Measure = keyof typeof ringValues;

const sectionTitle = 'text-sm font-medium text-heading';
const note = 'col-start-2 -col-end-1 mb-2 text-sm text-muted last:mb-0';

function Ring({
    measure,
    value,
    text,
    label
}: {
    measure: Measure;
    value: number;
    text: string;
    label: string;
}) {
    return (
        <span className="relative grid h-18 w-16 grid-rows-[3.5rem_1rem] place-items-center">
            {/* r = 100 / 2π, so the dash array reads in percent. */}
            <svg
                viewBox="0 0 36 36"
                aria-hidden
                className="absolute top-0 left-1 size-14 -rotate-90 fill-none stroke-[3.5]"
            >
                <circle cx="18" cy="18" r="15.915" className="stroke-border" />
                <circle
                    cx="18"
                    cy="18"
                    r="15.915"
                    strokeLinecap="round"
                    strokeDasharray={`${String(value)} 100`}
                    className={ringValues[measure]}
                />
            </svg>
            <b className="relative text-xs font-semibold tracking-[-0.01em] text-heading tabular-nums">
                {text}
            </b>{' '}
            <span className="text-xs/4 whitespace-nowrap text-muted">{label}</span>{' '}
        </span>
    );
}

function Stat({
    measure,
    label,
    value,
    children
}: {
    measure: Measure;
    label: string;
    value: string;
    children: ReactNode;
}) {
    return (
        <>
            <span className={`size-2 self-center rounded-full ${statKeys[measure]}`} />
            <span className={sectionTitle}>{label}</span>
            <b className="text-right font-semibold text-heading tabular-nums">{value}</b>
            <span className={note}>{children}</span>
        </>
    );
}

/** The three rings of a Project or Source header, and the Coverage details they open. */
export function CoverageMeter({
    open,
    onOpenChange,
    scope,
    coverage,
    knownWords,
    totalWords,
    unrecognized = 0,
    target,
    targetSetOn,
    wordsLeft,
    jlpt,
    onShowGapWords,
    onChangeTarget
}: CoverageMeterProps) {
    const { t } = useTranslation();
    const jlptId = useId();
    const known = share(knownWords, totalWords);
    // Floored, so the ring never reads 100% before the target is reached.
    const progress = Math.floor(Math.min(100, share(coverage, target)));
    const reached = coverage >= target;
    const fromProject = targetSetOn === 'project';

    const coverageText = t('patterns.coverageMeter.coveragePercent', { value: coverage });
    const knownText = t('patterns.coverageMeter.percent', { value: known });
    const progressText = t('patterns.coverageMeter.percent', { value: progress });

    let counts: string;
    if (scope.kind === 'source') {
        counts = t('patterns.coverageMeter.countsSource');
    } else if (scope.average) {
        counts = t('patterns.coverageMeter.countsAverage', { count: scope.sources });
    } else {
        counts = t('patterns.coverageMeter.countsPooled', { count: scope.sources });
    }

    let left: string;
    if (reached) {
        left = t('patterns.coverageMeter.reached', { target });
    } else if (fromProject) {
        left = t('patterns.coverageMeter.leftProject', { count: wordsLeft, target });
    } else {
        left = t('patterns.coverageMeter.left', { count: wordsLeft, target });
    }

    return (
        <Popover.Root open={open} onOpenChange={next => onOpenChange(next)}>
            <Popover.Trigger
                // Starts with the visible text in its order (value, then name), so voice control finds it.
                aria-label={t('patterns.coverageMeter.label', {
                    coverage,
                    known,
                    progress,
                    target
                })}
                className={
                    'flex cursor-pointer items-center gap-3 rounded-lg border border-transparent p-1 ' +
                    'hover:border-base hover:bg-muted data-popup-open:border-base data-popup-open:bg-muted'
                }
            >
                <Ring
                    measure="cov"
                    value={coverage}
                    text={coverageText}
                    label={t('patterns.coverageMeter.coverage')}
                />
                <Ring
                    measure="known"
                    value={known}
                    text={knownText}
                    label={t('patterns.coverageMeter.known')}
                />
                <Ring
                    measure="goal"
                    value={progress}
                    text={progressText}
                    label={t('patterns.coverageMeter.ofTarget')}
                />
            </Popover.Trigger>
            <Popover.Popup
                aria-label={t(
                    scope.kind === 'source'
                        ? 'patterns.coverageMeter.sourceTitle'
                        : 'patterns.coverageMeter.projectTitle'
                )}
                align="end"
                className="w-100"
            >
                <div className="grid grid-cols-[0.5rem_minmax(0,1fr)_auto] items-baseline gap-x-2 gap-y-1">
                    <Stat
                        measure="cov"
                        label={t('patterns.coverageMeter.coverage')}
                        value={coverageText}
                    >
                        {counts}
                    </Stat>
                    <Stat
                        measure="known"
                        label={t('patterns.coverageMeter.known')}
                        value={knownText}
                    >
                        {unrecognized > 0
                            ? t('patterns.coverageMeter.knownWordsUnrecognized', {
                                  known: knownWords,
                                  count: totalWords,
                                  unknown: totalWords - knownWords,
                                  unrecognized
                              })
                            : t('patterns.coverageMeter.knownWords', {
                                  known: knownWords,
                                  count: totalWords
                              })}
                    </Stat>
                    <Stat
                        measure="goal"
                        label={t('patterns.coverageMeter.ofTarget')}
                        value={progressText}
                    >
                        {left}
                    </Stat>
                </div>
                {jlpt === undefined || jlpt.length === 0 ? null : (
                    <>
                        <Separator />
                        <div className="flex flex-col gap-1.5">
                            <span id={jlptId} className={sectionTitle}>
                                {t('patterns.coverageMeter.jlpt')}{' '}
                                <Meta>{t('patterns.coverageMeter.unofficial')}</Meta>
                            </span>
                            {/* The table's edges line up with the popover's padding. */}
                            <Table
                                density="compact"
                                aria-labelledby={jlptId}
                                className="[&_:is(th,td):first-child]:ps-0 [&_:is(th,td):last-child]:pe-0"
                            >
                                <TableHead>
                                    <TableRow>
                                        <TableHeaderCell>
                                            {t('patterns.coverageMeter.level')}
                                        </TableHeaderCell>
                                        <TableHeaderCell numeric>
                                            {t('patterns.coverageMeter.words')}
                                        </TableHeaderCell>
                                        <TableHeaderCell numeric>
                                            {t('patterns.coverageMeter.known')}
                                        </TableHeaderCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {jlpt.map(row => (
                                        <TableRow key={row.level ?? 0}>
                                            <TableCell>
                                                {row.level === null
                                                    ? t('patterns.coverageMeter.noLevel')
                                                    : t('patterns.coverageMeter.levelName', {
                                                          level: row.level
                                                      })}
                                            </TableCell>
                                            <TableCell numeric>
                                                {t('patterns.coverageMeter.count', {
                                                    count: row.words
                                                })}
                                            </TableCell>
                                            <TableCell numeric>
                                                {t('patterns.coverageMeter.count', {
                                                    count: row.known
                                                })}
                                                <Meta className="ms-1.5">
                                                    {t('patterns.coverageMeter.percent', {
                                                        value: share(row.known, row.words)
                                                    })}
                                                </Meta>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                    </>
                )}
                <Separator />
                <div className="flex items-center gap-2">
                    {reached || onShowGapWords === undefined ? null : (
                        <Popover.Close render={<Button size="sm" />} onClick={onShowGapWords}>
                            {t('patterns.coverageMeter.showGapWords')}
                        </Popover.Close>
                    )}
                    <Popover.Close
                        className={`ms-auto cursor-pointer ${linkClasses({ size: 'sm' })}`}
                        onClick={onChangeTarget}
                    >
                        {t(
                            fromProject
                                ? 'patterns.coverageMeter.changeProjectTarget'
                                : 'patterns.coverageMeter.changeTarget'
                        )}
                    </Popover.Close>
                </div>
            </Popover.Popup>
        </Popover.Root>
    );
}
