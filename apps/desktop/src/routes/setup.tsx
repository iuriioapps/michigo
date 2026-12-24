import type { TokenizerState } from '@michigo/core/schemas';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
    TokenizerFailure,
    megabytes,
    useTokenizer
} from '@/components/features/tokenizer-download';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Meta } from '@/components/ui/meta';
import { Progress } from '@/components/ui/progress';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeaderCell,
    TableRow,
    numericClasses
} from '@/components/ui/table';
import { useToastManager } from '@/components/ui/toast';
import { manifestUrl, otherManifestHost, setupItems, useSetupProblems } from '@/fake/setup';

export const Route = createFileRoute('/setup')({ component: Setup });

/**
 * The first start, without the sidebar: the required Tokenizer dictionary download, and the
 * optional Reference data that follows it.
 */
function Setup() {
    const { t } = useTranslation();
    const titleId = useId();
    const titleRef = useRef<HTMLHeadingElement>(null);
    const openNoteId = useId();
    const referenceId = useId();
    const toasts = useToastManager();
    const navigate = useNavigate();
    const tokenizer = useTokenizer().data ?? { state: 'checking' };
    const [chosen, setChosen] = useState<ReadonlySet<string>>(
        new Set(setupItems.map(item => item.id))
    );
    const problems = useSetupProblems();
    const [otherOpen, setOtherOpen] = useState(false);
    const installed = tokenizer.state === 'ready';

    return (
        <div className="grid h-screen grid-cols-[minmax(22.5rem,3fr)_5fr] overflow-hidden">
            <section
                aria-labelledby={titleId}
                className="flex flex-col gap-6 overflow-y-auto px-14 pb-10"
            >
                {/* The window drag band, which a page header carries elsewhere. */}
                <div className="titlebar-drag sticky top-0 z-1 h-(--titlebar-inset) shrink-0 bg-base" />
                <div className="mt-8 flex flex-col gap-2">
                    <h1 id={titleId} ref={titleRef} tabIndex={-1} className="outline-none">
                        {t('setup.title')}
                    </h1>
                    <p className="text-muted">{t('setup.intro')}</p>
                </div>
                <div className="flex flex-col gap-3">
                    <div className="flex items-baseline gap-2">
                        <h2>{t('setup.tokenizer')}</h2>
                        <Meta>{t('setup.required')}</Meta>
                    </div>
                    <p className="text-sm text-muted">
                        {t('setup.tokenizerCredit', { build: 'UniDic 2025.12' })}
                    </p>
                    <TokenizerProgress tokenizer={tokenizer} />
                    {tokenizer.state === 'failed' ? (
                        <TokenizerFailure failure={tokenizer} headingRef={titleRef} />
                    ) : null}
                </div>
                <div className="flex flex-col gap-2">
                    <Button
                        variant="primary"
                        className="self-start"
                        // aria-disabled keeps it in the tab order with its reason.
                        aria-disabled={!installed || undefined}
                        aria-describedby={openNoteId}
                        onClick={() => {
                            if (installed) {
                                // Back must not return to a finished first start.
                                void navigate({ to: '/', replace: true });
                            }
                        }}
                    >
                        {t('setup.open')}
                    </Button>
                    <p id={openNoteId} className="text-sm text-muted">
                        {t('setup.openNote')}
                    </p>
                    {/* Says once that Michigo can open, where the counter would speak every tick. */}
                    <output className="sr-only">{installed ? t('setup.ready') : ''}</output>
                </div>
            </section>
            <section
                aria-labelledby={referenceId}
                className="flex flex-col gap-4 overflow-y-auto border-l border-base bg-surface px-12 pb-10"
            >
                <div className="titlebar-drag sticky top-0 z-1 h-(--titlebar-inset) shrink-0 bg-surface" />
                <div className="mt-8 flex items-baseline gap-2">
                    <h2 id={referenceId}>{t('setup.reference')}</h2>
                    <Meta>{t('setup.optional')}</Meta>
                </div>
                <p className="text-sm text-muted">{t('setup.referenceNote')}</p>
                {problems.manifest === 'unreachable' ? (
                    <Banner tone="warn">{t('setup.manifestUnreachable')}</Banner>
                ) : null}
                {problems.manifest === 'newer' ? (
                    <Banner tone="warn">{t('setup.manifestNewer')}</Banner>
                ) : null}
                <div className="flex items-center gap-3 text-sm">
                    <span className="text-muted">{t('setup.manifest')}</span>
                    <code className="min-w-0 flex-1 truncate font-mono">{manifestUrl}</code>
                    <Button
                        size="sm"
                        onClick={() => {
                            setOtherOpen(true);
                        }}
                    >
                        {t('setup.anotherManifest')}
                    </Button>
                </div>
                <Table density="compact">
                    <TableHead>
                        <TableRow>
                            <TableHeaderCell className="w-10">
                                <span className="sr-only">{t('setup.download')}</span>
                            </TableHeaderCell>
                            <TableHeaderCell>{t('setup.item')}</TableHeaderCell>
                            <TableHeaderCell>{t('setup.kind')}</TableHeaderCell>
                            <TableHeaderCell className={numericClasses}>
                                {t('setup.size')}
                            </TableHeaderCell>
                            <TableHeaderCell>{t('setup.license')}</TableHeaderCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {setupItems.map(item => (
                            <TableRow key={item.id}>
                                <TableCell>
                                    <Checkbox
                                        aria-label={t('setup.downloadItem', { name: item.name })}
                                        checked={chosen.has(item.id)}
                                        onCheckedChange={checked => {
                                            setChosen(current => {
                                                const next = new Set(current);

                                                if (checked) {
                                                    next.add(item.id);
                                                } else {
                                                    next.delete(item.id);
                                                }

                                                return next;
                                            });
                                        }}
                                    />
                                </TableCell>
                                <TableCell>{item.name}</TableCell>
                                <TableCell className="text-muted">
                                    {t(`setup.kinds.${item.kind}`)}
                                </TableCell>
                                <TableCell className={numericClasses}>
                                    {problems.failedItems.includes(item.id) ? (
                                        <span className="inline-flex items-center gap-2">
                                            <span className="text-error">
                                                {t('setup.notAvailable')}
                                            </span>
                                            <Button
                                                size="sm"
                                                aria-label={t('setup.retryItem', {
                                                    name: item.name
                                                })}
                                                onClick={() => {
                                                    toasts.add({
                                                        title: t('setup.retrying', {
                                                            name: item.name
                                                        })
                                                    });
                                                }}
                                            >
                                                {t('setup.failure.retry')}
                                            </Button>
                                        </span>
                                    ) : item.sizeMb === undefined ? (
                                        <span className="text-muted">{t('setup.notListed')}</span>
                                    ) : (
                                        t('setup.megabytes', { value: item.sizeMb })
                                    )}
                                </TableCell>
                                <TableCell className="text-sm">{item.license}</TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </section>
            <ConfirmDialog
                open={otherOpen}
                onClose={() => {
                    setOtherOpen(false);
                }}
                title={t('setup.otherManifest.title', { host: otherManifestHost })}
                confirmLabel={t('setup.otherManifest.confirm')}
                cancelLabel={t('setup.otherManifest.cancel')}
                onConfirm={() => {
                    setOtherOpen(false);
                    toasts.add({ title: t('setup.manifestChosen') });
                }}
            >
                <p>{t('setup.otherManifest.body')}</p>
            </ConfirmDialog>
        </div>
    );
}

function TokenizerProgress({ tokenizer }: { tokenizer: TokenizerState }) {
    const { t } = useTranslation();

    if (tokenizer.state === 'checking' || tokenizer.state === 'ready') {
        return tokenizer.state === 'ready' ? (
            <p className="text-3xl font-semibold text-heading">{t('setup.installed')}</p>
        ) : null;
    }
    const done = megabytes(tokenizer.doneBytes);
    const total = megabytes(tokenizer.totalBytes);
    const percent = Math.floor((tokenizer.doneBytes / tokenizer.totalBytes) * 100);
    const installing = tokenizer.state === 'installing';
    const seconds = tokenizer.state === 'downloading' ? tokenizer.secondsLeft : undefined;

    return (
        <>
            <p className="flex flex-wrap items-baseline gap-x-2">
                <span className="text-3xl font-semibold whitespace-nowrap text-heading tabular-nums">
                    {installing ? t('setup.installing') : t('setup.megabytes', { value: done })}
                </span>
                <span className="whitespace-nowrap text-muted tabular-nums">
                    {installing
                        ? t('setup.percent', { value: percent })
                        : t('setup.of', { value: total })}
                </span>
                {seconds === undefined ? null : (
                    <span className="ml-auto text-sm whitespace-nowrap text-muted">
                        {t('setup.minutesLeft', { count: Math.max(1, Math.round(seconds / 60)) })}
                    </span>
                )}
            </p>
            <Progress
                size={8}
                aria-label={t('setup.tokenizer')}
                getAriaValueText={() =>
                    installing
                        ? t('setup.percent', { value: percent })
                        : t('setup.progress', { done, total })
                }
                value={tokenizer.doneBytes}
                max={tokenizer.totalBytes}
            />
        </>
    );
}
