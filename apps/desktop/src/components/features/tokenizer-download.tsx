import type { TokenizerState } from '@michigo/core/schemas';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { RefObject } from 'react';
import { useTranslation } from 'react-i18next';

import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { orpc } from '@/lib/rpc';

/** The Tokenizer dictionary, as main reports it. */
export function useTokenizer() {
    return useQuery(orpc.tokenizer.state.experimental_liveOptions());
}

export const megabytes = (bytes: number) => Math.round(bytes / 1_000_000);
/** Rounded so that the need never looks smaller than the free space. */
const gigabytes = (bytes: number, round: (value: number) => number) =>
    round(bytes / 100_000_000) / 10;

/** Why the download stopped, and the way on. */
export function TokenizerFailure({
    failure,
    headingRef
}: {
    failure: Extract<TokenizerState, { state: 'failed' }>;
    /** Takes the focus on a retry, which removes the button. */
    headingRef: RefObject<HTMLHeadingElement | null>;
}) {
    const { t } = useTranslation();
    const queryClient = useQueryClient();
    // The next state of main ends this screen. Until then a repeat does nothing.
    const retry = useMutation(
        orpc.tokenizer.retry.mutationOptions({
            meta: { refresh: false },
            // The connection that failed here can have failed for the Manifest beside it too.
            onSuccess: () => {
                void queryClient.invalidateQueries({ queryKey: orpc.manifest.key() });
            }
        })
    );
    const [text, action] = ((): [string, string] => {
        switch (failure.code) {
            case 'download.noConnection': {
                return [t('setup.failure.offline'), t('setup.failure.retry')];
            }
            case 'download.failed': {
                if (failure.doneBytes === 0) {
                    return [t('setup.failure.refused'), t('setup.failure.retry')];
                }

                return [
                    t('setup.failure.interrupted', {
                        done: megabytes(failure.doneBytes),
                        total: megabytes(failure.totalBytes)
                    }),
                    t('setup.failure.retry')
                ];
            }
            case 'download.noSpace': {
                return [
                    t('setup.failure.disk', {
                        needed: gigabytes(failure.disk?.neededBytes ?? 0, Math.ceil),
                        free: gigabytes(failure.disk?.freeBytes ?? 0, Math.floor)
                    }),
                    t('setup.failure.checkAgain')
                ];
            }
            case 'download.wrongHash': {
                return [t('setup.failure.mismatch'), t('setup.failure.downloadAgain')];
            }
            case 'download.notSaved': {
                return [t('setup.failure.notSaved'), t('setup.failure.retry')];
            }
            case 'tokenizer.badArchive': {
                return [t('setup.failure.badArchive'), t('setup.failure.retry')];
            }
            default: {
                return [t('setup.failure.other'), t('setup.failure.retry')];
            }
        }
    })();

    return (
        <div role="alert" className="flex flex-col gap-2">
            <Banner
                tone="error"
                action={
                    <Button
                        size="sm"
                        aria-disabled={retry.isPending || undefined}
                        aria-busy={retry.isPending || undefined}
                        onClick={() => {
                            if (!retry.isPending) {
                                retry.mutate(undefined);
                                headingRef.current?.focus();
                            }
                        }}
                    >
                        {action}
                    </Button>
                }
            >
                {text}
            </Banner>
            {failure.code === 'download.wrongHash' ? (
                <p className="text-sm text-muted">{t('setup.failure.mismatchNote')}</p>
            ) : null}
        </div>
    );
}
