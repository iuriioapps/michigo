import type { TokenizerState } from '@michigo/core/schemas';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import {
    TokenizerFailure,
    megabytes,
    useTokenizer
} from '@/components/features/tokenizer-download';
import { Button } from '@/components/ui/button';
import { Meta } from '@/components/ui/meta';
import { Progress } from '@/components/ui/progress';

import { SetupReference } from './-components/setup-reference';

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
    const navigate = useNavigate();
    const tokenizer = useTokenizer().data ?? { state: 'checking' };
    const installed = tokenizer.state === 'ready';

    return (
        <div className="grid h-screen grid-cols-[minmax(22.5rem,3fr)_5fr] overflow-hidden max-[40rem]:block max-[40rem]:overflow-y-auto">
            <section
                aria-labelledby={titleId}
                className="flex flex-col gap-6 overflow-y-auto px-14 pb-10 max-[40rem]:overflow-visible"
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
                    <div className="flex flex-wrap items-baseline gap-x-2">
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
            <SetupReference />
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
