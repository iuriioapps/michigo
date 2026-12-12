import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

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
import {
    diskSpace,
    manifestUrl,
    otherManifestHost,
    setSetupProblems,
    setTokenizerInstalled,
    setupItems,
    tokenizer,
    useSetupProblems,
    type DownloadFailure
} from '@/fake/setup';

export const Route = createFileRoute('/setup')({ component: Setup });

// The fake download's step and pace: it finishes in a few seconds.
const stepMb = 16;
const tick = 250;

/**
 * The first start, without the sidebar: the required Tokenizer dictionary download, and the
 * optional Reference data that follows it.
 * shortcut: the download runs on a timer, until main downloads the Tokenizer dictionary.
 */
function Setup() {
    const { t } = useTranslation();
    const titleId = useId();
    const openNoteId = useId();
    const referenceId = useId();
    const toasts = useToastManager();
    const navigate = useNavigate();
    const [doneMb, setDoneMb] = useState(tokenizer.doneMb);
    const [chosen, setChosen] = useState<ReadonlySet<string>>(
        new Set(setupItems.map(item => item.id))
    );
    const problems = useSetupProblems();
    const [otherOpen, setOtherOpen] = useState(false);
    const installed = doneMb >= tokenizer.totalMb;
    // A failed download stops where it is; Retry clears the failure and it goes on.
    const stopped = problems.download !== undefined;
    const minutes = Math.max(1, Math.round((tokenizer.totalMb - doneMb) / tokenizer.mbPerMinute));

    useEffect(() => {
        const timer = stopped
            ? undefined
            : setInterval(() => {
                  setDoneMb(current => Math.min(tokenizer.totalMb, current + stepMb));
              }, tick);

        return () => {
            clearInterval(timer);
        };
    }, [stopped]);

    return (
        <div className="grid h-screen grid-cols-[minmax(22.5rem,3fr)_5fr] overflow-hidden">
            <section
                aria-labelledby={titleId}
                className="flex flex-col gap-6 overflow-y-auto px-14 pb-10"
            >
                {/* The window drag band, which a page header carries elsewhere. */}
                <div className="titlebar-drag sticky top-0 z-1 h-(--titlebar-inset) shrink-0 bg-base" />
                <div className="mt-8 flex flex-col gap-2">
                    <h1 id={titleId}>{t('setup.title')}</h1>
                    <p className="text-muted">{t('setup.intro')}</p>
                </div>
                <div className="flex flex-col gap-3">
                    <div className="flex items-baseline gap-2">
                        <h2>{t('setup.tokenizer')}</h2>
                        <Meta>{t('setup.required')}</Meta>
                    </div>
                    <p className="text-sm text-muted">
                        {t('setup.tokenizerCredit', { build: tokenizer.build })}
                    </p>
                    <p className="flex flex-wrap items-baseline gap-x-2">
                        <span className="text-3xl font-semibold whitespace-nowrap text-heading tabular-nums">
                            {t('setup.megabytes', { value: doneMb })}
                        </span>
                        <span className="whitespace-nowrap text-muted">
                            {t('setup.of', { value: tokenizer.totalMb })}
                        </span>
                        <span className="ml-auto text-sm whitespace-nowrap text-muted">
                            {installed
                                ? t('setup.installed')
                                : t('setup.minutesLeft', { count: minutes })}
                        </span>
                    </p>
                    <Progress
                        size={8}
                        aria-label={t('setup.tokenizer')}
                        getAriaValueText={() =>
                            t('setup.progress', { done: doneMb, total: tokenizer.totalMb })
                        }
                        value={doneMb}
                        max={tokenizer.totalMb}
                    />
                    {problems.download === undefined ? null : (
                        <DownloadFailureBanner failure={problems.download} doneMb={doneMb} />
                    )}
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
                                setTokenizerInstalled(true);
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

// shortcut: each action clears the fixture failure, until main retries the download.
function clearFailure() {
    setSetupProblems({ download: undefined });
}

/** Why the Tokenizer dictionary download stopped, and the way on: Retry, Check again or a reset. */
function DownloadFailureBanner({ failure, doneMb }: { failure: DownloadFailure; doneMb: number }) {
    const { t } = useTranslation();

    switch (failure) {
        case 'interrupted': {
            return (
                <Banner
                    tone="error"
                    action={
                        <Button size="sm" onClick={clearFailure}>
                            {t('setup.failure.retry')}
                        </Button>
                    }
                >
                    {t('setup.failure.interrupted')}{' '}
                    {t('setup.failure.kept', { done: doneMb, total: tokenizer.totalMb })}
                </Banner>
            );
        }
        case 'disk': {
            return (
                <Banner
                    tone="error"
                    action={
                        <Button size="sm" onClick={clearFailure}>
                            {t('setup.failure.checkAgain')}
                        </Button>
                    }
                >
                    {t('setup.failure.disk', {
                        needed: diskSpace.neededGb,
                        free: diskSpace.freeGb
                    })}
                </Banner>
            );
        }
        case 'mismatch': {
            return (
                <div className="flex flex-col gap-2">
                    <Banner tone="error">{t('setup.failure.mismatch')}</Banner>
                    <div className="flex flex-wrap gap-2">
                        <Button size="sm" onClick={clearFailure}>
                            {t('setup.failure.resetManifest')}
                        </Button>
                        <Button size="sm" onClick={clearFailure}>
                            {t('setup.failure.downloadAgain')}
                        </Button>
                    </div>
                    <p className="text-sm text-muted">{t('setup.failure.mismatchNote')}</p>
                </div>
            );
        }
        default: {
            return (
                <Banner
                    tone="error"
                    action={
                        <Button size="sm" onClick={clearFailure}>
                            {t('setup.failure.retry')}
                        </Button>
                    }
                >
                    {t('setup.failure.offline')}
                </Banner>
            );
        }
    }
}
