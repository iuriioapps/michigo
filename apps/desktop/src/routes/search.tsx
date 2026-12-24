import { Link, createFileRoute, useLocation } from '@tanstack/react-router';
import { Fragment, useId, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { z } from 'zod';

import { AddWordDialog } from '@/components/features/add-word-dialog';
import { PageHeader } from '@/components/patterns/page-header';
import { SidePanel } from '@/components/patterns/side-panel';
import { WordDetail } from '@/components/patterns/word-detail';
import { WordTable } from '@/components/patterns/word-table';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { linkClasses } from '@/components/ui/link';
import { SegmentedControl } from '@/components/ui/segmented-control';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeaderCell,
    TableRow
} from '@/components/ui/table';
import { useToastManager } from '@/components/ui/toast';
import { searchFixtures, type SearchScope } from '@/fake/search';
import { fakeWordDetail } from '@/fake/words';
import { textLang } from '@/lib/lang';
import { useMediaQuery } from '@/lib/use-media-query';
import type { DataTableSort } from '@/components/ui/data-table';
import { sorted } from '@/components/features/word-view-rows';

export const Route = createFileRoute('/search')({
    validateSearch: z.object({ q: z.string().default('').catch('') }),
    // Each query starts over: its own Scope, closed panel and first Sentences.
    remountDeps: ({ search }) => search.q,
    component: SearchPage
});

const scopes: SearchScope[] = ['source', 'project', 'everything'];

// The Sentences shown before Show all.
const firstSentences = 3;

/** The text with each match of `query` marked. */
function Marked({ text, query }: { text: string; query: string }) {
    const parts = text.split(query);

    return parts.map((part, index) => (
        // oxlint-disable-next-line react/no-array-index-key -- the parts of one fixed text
        <Fragment key={index}>
            {part}
            {index < parts.length - 1 ? (
                <mark className="rounded-[2px] bg-highlight text-highlight">{query}</mark>
            ) : null}
        </Fragment>
    ));
}

/**
 * Search: the words and Sentences that hold the query, in this Source, this Project or
 * everywhere. It matches the exact characters.
 */
function SearchPage() {
    const { t } = useTranslation();
    const wordsId = useId();
    const sentencesId = useId();
    const toasts = useToastManager();
    const { q } = Route.useSearch();
    // The page the search started from, which This Source and This Project search.
    const from = useLocation({ select: location => location.state.searchFrom });
    // The learner's choice, until it no longer applies, such as This Source after a search from
    // another Project with the same text.
    const [chosen, setScope] = useState<SearchScope>();
    const [openId, setOpenId] = useState<string>();
    const [allSentences, setAllSentences] = useState(false);
    const [addOpen, setAddOpen] = useState(false);
    const [sort, setSort] = useState<DataTableSort>({ id: 'word', desc: false });
    // shortcut: Known changes stay in this page, until the Search feature writes them to main.
    const [known, setKnown] = useState<ReadonlyMap<string, boolean>>(new Map());
    const setKnownOf = (id: string, value: boolean) => {
        setKnown(current => new Map(current).set(id, value));
    };
    const available = scopes.filter(
        item =>
            (item !== 'source' || from?.sourceId !== undefined) &&
            (item !== 'project' || from?.projectId !== undefined)
    );
    // The narrowest scope that applies comes first.
    const scope =
        chosen !== undefined && available.includes(chosen)
            ? chosen
            : (available[0] ?? 'everything');
    const found = searchFixtures(q, scope, from?.projectId, from?.sourceId);
    const words = sorted(
        found.words.map(word => ({ ...word, known: known.get(word.id) ?? word.known })),
        sort
    );
    const open = words.find(word => word.id === openId);
    const shown = allSentences ? found.sentences : found.sentences.slice(0, firstSentences);
    // Zoomed in, the page has no room left beside the panel.
    const wide = useMediaQuery('(min-width: 56.25rem)');
    const nothing = found.words.length === 0 && found.sentences.length === 0;

    return (
        <div className="relative flex h-full min-h-0">
            <div className="flex min-w-0 flex-1 flex-col overflow-y-auto">
                <PageHeader
                    // Only the query is Japanese, so a screen reader keeps its voice for "Search".
                    title={
                        <Trans
                            i18nKey="search.title"
                            values={{ query: q }}
                            components={{ query: <span lang={textLang(q)} /> }}
                        />
                    }
                    description={t('search.summary', {
                        words: t('search.words', { count: found.words.length }),
                        sentences: t('search.sentences', { count: found.sentences.length })
                    })}
                    actions={
                        // This Source and This Project show only when the search started there;
                        // with Everything alone there is nothing to choose.
                        available.length < 2 ? undefined : (
                            <SegmentedControl<SearchScope>
                                aria-label={t('search.scope')}
                                value={scope}
                                onChange={setScope}
                                options={available.map(item => ({
                                    value: item,
                                    label: t(`search.scopes.${item}`)
                                }))}
                            />
                        )
                    }
                />
                {nothing ? (
                    <EmptyState
                        className="mx-8"
                        heading={t('search.empty.heading')}
                        headingLevel={2}
                        description={
                            <>
                                <span className="block">
                                    <Trans
                                        i18nKey={`search.empty.where.${scope}`}
                                        values={{ query: q }}
                                        components={{
                                            query: (
                                                <span
                                                    lang={textLang(q)}
                                                    className="font-medium text-heading"
                                                />
                                            )
                                        }}
                                    />
                                </span>
                                <span className="block">{t('search.empty.description')}</span>
                            </>
                        }
                        action={
                            <div className="flex flex-col items-center gap-3">
                                <div className="flex gap-2">
                                    {scope === 'everything' ? null : (
                                        <Button
                                            size="sm"
                                            onClick={() => {
                                                setScope('everything');
                                            }}
                                        >
                                            {t('search.empty.everything')}
                                        </Button>
                                    )}
                                    <Button
                                        size="sm"
                                        onClick={() => {
                                            setAddOpen(true);
                                        }}
                                    >
                                        {t('search.empty.addWord')}
                                    </Button>
                                </div>
                                <p className="text-sm text-muted">{t('search.empty.exact')}</p>
                            </div>
                        }
                    />
                ) : (
                    <div className="flex flex-col gap-8 px-8 pb-8">
                        {found.words.length === 0 ? null : (
                            <section aria-labelledby={wordsId} className="flex flex-col gap-2">
                                <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                                    <h2 id={wordsId}>{t('search.wordsHeading')}</h2>
                                    <span className="text-sm text-muted">
                                        {t('search.openHint')}
                                    </span>
                                </div>
                                <WordTable
                                    view="search"
                                    columnSet={open === undefined ? 'full' : 'panel'}
                                    rowCount={words.length}
                                    getRow={index => words[index]}
                                    sort={sort}
                                    onSortChange={setSort}
                                    openWordId={openId}
                                    onOpenWord={setOpenId}
                                    onPlay={() => undefined}
                                    onKnownChange={setKnownOf}
                                />
                            </section>
                        )}
                        {found.sentences.length === 0 ? null : (
                            <section aria-labelledby={sentencesId} className="flex flex-col gap-2">
                                <h2 id={sentencesId}>{t('search.sentencesHeading')}</h2>
                                <Table>
                                    <TableHead>
                                        <TableRow>
                                            <TableHeaderCell>
                                                {t('search.sentence')}
                                            </TableHeaderCell>
                                            <TableHeaderCell>{t('search.source')}</TableHeaderCell>
                                        </TableRow>
                                    </TableHead>
                                    <TableBody>
                                        {shown.map(sentence => (
                                            <TableRow key={sentence.id}>
                                                <TableCell lang="ja" className="text-lg">
                                                    <Marked text={sentence.text} query={q} />
                                                </TableCell>
                                                <TableCell>
                                                    <Link
                                                        to="/projects/$projectId/sources/$sourceId/reader"
                                                        params={{
                                                            projectId: sentence.projectId,
                                                            sourceId: sentence.sourceId
                                                        }}
                                                        lang={textLang(sentence.source)}
                                                        className={linkClasses()}
                                                    >
                                                        {sentence.source}
                                                    </Link>
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                        {found.sentences.length > shown.length ? (
                                            <TableRow>
                                                <TableCell colSpan={2}>
                                                    <span className="mr-4 text-muted">
                                                        {t('search.more', {
                                                            count:
                                                                found.sentences.length -
                                                                shown.length
                                                        })}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        className={linkClasses()}
                                                        onClick={() => {
                                                            setAllSentences(true);
                                                        }}
                                                    >
                                                        {t('search.showAll')}
                                                    </button>
                                                </TableCell>
                                            </TableRow>
                                        ) : null}
                                    </TableBody>
                                </Table>
                            </section>
                        )}
                    </div>
                )}
            </div>
            <SidePanel
                mode={wide ? 'docked' : 'over'}
                open={open !== undefined}
                onClose={() => {
                    setOpenId(undefined);
                }}
                aria-label={t('search.detail')}
            >
                {open === undefined ? null : (
                    <WordDetail
                        {...fakeWordDetail(open)}
                        known={open.known}
                        cardQueue="none"
                        onKnownChange={value => {
                            setKnownOf(open.id, value);
                        }}
                        onAddToCardQueue={() => undefined}
                        onRemoveFromCardQueue={() => undefined}
                        onPlay={() => undefined}
                    />
                )}
            </SidePanel>
            <AddWordDialog
                open={addOpen}
                onClose={() => {
                    setAddOpen(false);
                }}
                onAdd={texts => {
                    toasts.add({
                        title: t('addWord.added', { count: texts.length }),
                        type: 'success'
                    });
                }}
            />
        </div>
    );
}
