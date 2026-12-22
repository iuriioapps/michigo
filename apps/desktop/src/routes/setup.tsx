import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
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
import { manifestUrl, setTokenizerInstalled, setupItems, tokenizer } from '@/fake/setup';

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
    const toasts = useToastManager();
    const navigate = useNavigate();
    const [doneMb, setDoneMb] = useState(tokenizer.doneMb);
    const [chosen, setChosen] = useState<ReadonlySet<string>>(
        new Set(setupItems.map(item => item.id))
    );
    const installed = doneMb >= tokenizer.totalMb;
    const minutes = Math.max(1, Math.round((tokenizer.totalMb - doneMb) / tokenizer.mbPerMinute));

    useEffect(() => {
        const timer = setInterval(() => {
            setDoneMb(current => Math.min(tokenizer.totalMb, current + stepMb));
        }, tick);

        return () => {
            clearInterval(timer);
        };
    }, []);

    return (
        <div className="grid h-screen grid-cols-[minmax(360px,3fr)_5fr] overflow-hidden">
            <section
                aria-labelledby="setup-title"
                className="flex flex-col gap-6 overflow-y-auto px-14 pb-10"
            >
                {/* The window drag band, which a page header carries elsewhere. */}
                <div className="titlebar-drag sticky top-0 z-1 h-(--titlebar-inset) shrink-0 bg-base" />
                <div className="mt-8 flex flex-col gap-2">
                    <h1 id="setup-title">{t('setup.title')}</h1>
                    <p className="text-muted">{t('setup.intro')}</p>
                </div>
                <div className="flex flex-col gap-3">
                    <div className="flex items-baseline gap-2">
                        <h2>{t('setup.tokenizer')}</h2>
                        <Meta>{t('setup.required')}</Meta>
                    </div>
                    <p className="text-[13px] text-muted">
                        {t('setup.tokenizerCredit', { build: tokenizer.build })}
                    </p>
                    <p className="flex flex-wrap items-baseline gap-x-2">
                        <span className="text-[32px] font-semibold whitespace-nowrap text-heading tabular-nums">
                            {t('setup.megabytes', { value: doneMb })}
                        </span>
                        <span className="whitespace-nowrap text-muted">
                            {t('setup.of', { value: tokenizer.totalMb })}
                        </span>
                        <span className="ml-auto text-[13px] whitespace-nowrap text-muted">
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
                </div>
                <div className="flex flex-col gap-2">
                    <Button
                        variant="primary"
                        className="self-start"
                        // aria-disabled keeps it in the tab order with its reason.
                        aria-disabled={!installed || undefined}
                        aria-describedby="setup-open-note"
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
                    <p id="setup-open-note" className="text-[13px] text-muted">
                        {t('setup.openNote')}
                    </p>
                    {/* Says once that Michigo can open, where the counter would speak every tick. */}
                    <output className="sr-only">{installed ? t('setup.ready') : ''}</output>
                </div>
            </section>
            <section
                aria-labelledby="setup-reference"
                className="flex flex-col gap-4 overflow-y-auto border-l border-base bg-surface px-12 pb-10"
            >
                <div className="titlebar-drag sticky top-0 z-1 h-(--titlebar-inset) shrink-0 bg-surface" />
                <div className="mt-8 flex items-baseline gap-2">
                    <h2 id="setup-reference">{t('setup.reference')}</h2>
                    <Meta>{t('setup.optional')}</Meta>
                </div>
                <p className="text-[13px] text-muted">{t('setup.referenceNote')}</p>
                <div className="flex items-center gap-3 text-[13px]">
                    <span className="text-muted">{t('setup.manifest')}</span>
                    <code className="min-w-0 flex-1 truncate font-mono">{manifestUrl}</code>
                    <Button
                        size="sm"
                        onClick={() => {
                            toasts.add({ title: t('setup.manifestChosen') });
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
                                    {item.sizeMb === undefined ? (
                                        <span className="text-muted">{t('setup.notListed')}</span>
                                    ) : (
                                        t('setup.megabytes', { value: item.sizeMb })
                                    )}
                                </TableCell>
                                <TableCell className="text-[13px]">{item.license}</TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </section>
        </div>
    );
}
