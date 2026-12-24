import { type Settings, SettingsSchema } from '@michigo/core/schemas';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { ConfirmDialog, Dialog, DialogActions } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Meta } from '@/components/ui/meta';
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
import { errorCode } from '@/lib/error-code';
import { orpc, rpc } from '@/lib/rpc';
import { useOpening } from '@/lib/use-opening';

// One after another, so each write starts from what the one before stored.
const scope = { id: 'settings' };
const wantKey = ['settings', 'want'];

const withItem = (skipped: readonly string[], id: string, wanted: boolean) =>
    wanted ? skipped.filter(other => other !== id) : [...new Set([...skipped, id])];

/** Stores whether the learner wants an item. It shows at once, and what is stored shows after the last write. */
function useWantItem() {
    const { t } = useTranslation();
    const toasts = useToastManager();
    const queryClient = useQueryClient();
    const { queryKey } = orpc.settings.get.queryOptions();
    const show = ({ id, wanted }: { id: string; wanted: boolean }) => {
        void queryClient.cancelQueries({ queryKey });
        queryClient.setQueryData<Settings>(
            queryKey,
            current =>
                current && {
                    ...current,
                    skippedReferenceData: withItem(current.skippedReferenceData, id, wanted)
                }
        );
    };

    return useMutation({
        // A refresh of the Manifest would hold the next write back.
        meta: { refresh: false },
        mutationKey: wantKey,
        scope,
        // From the stored list, which a write that failed did not change.
        mutationFn: async ({ id, wanted }: { id: string; wanted: boolean }) => {
            const { skippedReferenceData } = await rpc.settings.get();
            await rpc.settings.set({
                skippedReferenceData: withItem(skippedReferenceData, id, wanted)
            });
        },
        onMutate: show,
        onError: error => {
            toasts.add({ title: t('errors.inline', { code: errorCode(error) }), type: 'error' });
        },
        // This write still counts. Before the last one, a refresh would undo what the others show.
        onSettled: async () => {
            if (queryClient.isMutating({ mutationKey: wantKey }) === 1) {
                await queryClient.invalidateQueries({ queryKey });
            }
        }
    });
}

/** Changes the Manifest. The new one loads after the write, for as long as its host needs. */
function useChooseManifest() {
    const { t } = useTranslation();
    const toasts = useToastManager();
    const queryClient = useQueryClient();

    return useMutation({
        meta: { refresh: false },
        scope,
        // The ids belong to one Manifest, so the choice starts again with another.
        mutationFn: async (manifestUrl: string | null) =>
            rpc.settings.set({ manifestUrl, skippedReferenceData: [] }),
        onSuccess: async (_result, manifestUrl) => {
            toasts.add({
                title: manifestUrl === null ? t('setup.manifestReset') : t('setup.manifestChosen')
            });
            void queryClient.invalidateQueries({ queryKey: orpc.manifest.key() });
            await queryClient.invalidateQueries({ queryKey: orpc.settings.key() });
        },
        onError: error => {
            toasts.add({ title: t('errors.inline', { code: errorCode(error) }), type: 'error' });
        }
    });
}

/**
 * The optional half of the first start: the Manifest, and which of its Reference data to download.
 * shortcut: the choice is stored only, until the Reference data feature downloads it.
 */
export function SetupReference() {
    const { t } = useTranslation();
    const headingId = useId();
    const settings = useQuery(orpc.settings.get.queryOptions());
    const manifest = useQuery(orpc.manifest.get.queryOptions());
    const want = useWantItem();
    const choose = useChooseManifest();
    const chooseButton = useRef<HTMLButtonElement>(null);
    const [dialogOpen, setDialogOpen] = useState(false);
    const skipped = settings.data?.skippedReferenceData ?? [];
    const failure = settings.error ?? manifest.error;
    const loading = manifest.isFetching;
    const { problem, items = [] } = loading ? {} : (manifest.data ?? {});
    const chosen = settings.data?.manifestUrl ?? null;
    const url = chosen ?? (manifest.data?.own === true ? manifest.data.url : undefined);

    return (
        <section
            aria-labelledby={headingId}
            className="flex flex-col gap-4 overflow-y-auto border-l border-base bg-surface px-12 pb-10 max-[40rem]:overflow-visible max-[40rem]:border-t max-[40rem]:border-l-0"
        >
            <div className="titlebar-drag sticky top-0 z-1 h-(--titlebar-inset) shrink-0 bg-surface max-[40rem]:hidden" />
            <div className="mt-8 flex flex-wrap items-baseline gap-x-2">
                <h2 id={headingId}>{t('setup.reference')}</h2>
                <Meta>{t('setup.optional')}</Meta>
            </div>
            <p className="text-sm text-muted">{t('setup.referenceNote')}</p>
            {/* Always there, or a screen reader misses the first message. The margin takes the gap back. */}
            <output className="block empty:-mt-4">
                {loading ? (
                    <p className="text-sm text-muted">{t('setup.manifestLoading')}</p>
                ) : problem === 'manifest.newer' ? (
                    <Banner tone="warn">{t('setup.manifestNewer')}</Banner>
                ) : problem ? (
                    <Banner tone="warn">{t('setup.manifestUnreachable')}</Banner>
                ) : manifest.data !== undefined && items.length === 0 ? (
                    <p className="text-sm text-muted">{t('setup.noItems')}</p>
                ) : null}
            </output>
            {failure === null ? null : (
                <Banner role="alert" tone="error">
                    {t('errors.inline', { code: errorCode(failure) })}
                </Banner>
            )}
            <div className="flex flex-wrap items-center gap-3 text-sm">
                <span className="text-muted">{t('setup.manifest')}</span>
                <code className="min-w-40 flex-1 truncate font-mono" title={url}>
                    {url}
                </code>
                {chosen === null ? null : (
                    <Button
                        size="sm"
                        aria-disabled={choose.isPending || undefined}
                        aria-busy={choose.isPending || undefined}
                        onClick={() => {
                            if (!choose.isPending) {
                                choose.mutate(null);
                                // This button goes away.
                                chooseButton.current?.focus();
                            }
                        }}
                    >
                        {t('setup.resetManifest')}
                    </Button>
                )}
                <Button
                    ref={chooseButton}
                    size="sm"
                    onClick={() => {
                        setDialogOpen(true);
                    }}
                >
                    {t('setup.anotherManifest')}
                </Button>
            </div>
            {items.length === 0 || settings.data === undefined ? null : (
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
                        {items.map(item => (
                            <TableRow key={item.id}>
                                <TableCell>
                                    <Checkbox
                                        aria-label={t('setup.downloadItem', { name: item.title })}
                                        checked={!skipped.includes(item.id)}
                                        // The ids are of the Manifest that goes away.
                                        disabled={choose.isPending}
                                        onCheckedChange={checked => {
                                            want.mutate({ id: item.id, wanted: checked });
                                        }}
                                    />
                                </TableCell>
                                <TableCell className="min-w-32 wrap-anywhere">
                                    {item.title}
                                </TableCell>
                                <TableCell className="text-muted">
                                    {t(`setup.kinds.${item.kind}`)}
                                </TableCell>
                                <TableCell className={numericClasses}>
                                    {item.size === undefined ? (
                                        <span className="text-muted">{t('setup.notListed')}</span>
                                    ) : (
                                        t('setup.megabytes', {
                                            value: Math.max(0.1, Math.round(item.size / 1e5) / 10)
                                        })
                                    )}
                                </TableCell>
                                <TableCell className="min-w-32 text-sm wrap-anywhere">
                                    {t('setup.licenseAndCredit', {
                                        license: item.license,
                                        credit: item.credit
                                    })}
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            )}
            <OtherManifest
                open={dialogOpen}
                onClose={() => {
                    setDialogOpen(false);
                }}
                onChoose={next => {
                    choose.mutate(next);
                }}
            />
        </section>
    );
}

/** Asks for the address, and then warns once with the name of its host. */
function OtherManifest({
    open,
    onClose,
    onChoose
}: {
    open: boolean;
    onClose: () => void;
    onChoose: (url: string) => void;
}) {
    const { t } = useTranslation();
    const opening = useOpening(open);
    const [warned, setWarned] = useState<string>();
    // Kept while the dialog fades out.
    const [host, setHost] = useState('');

    return (
        <>
            <Dialog open={open} onClose={onClose} title={t('setup.anotherManifest')}>
                <AddressForm
                    key={opening}
                    onClose={onClose}
                    onSubmit={url => {
                        setHost(new URL(url).host);
                        setWarned(url);
                        onClose();
                    }}
                />
            </Dialog>
            <ConfirmDialog
                open={warned !== undefined}
                onClose={() => {
                    setWarned(undefined);
                }}
                title={t('setup.otherManifest.title', { host })}
                confirmLabel={t('setup.otherManifest.confirm')}
                cancelLabel={t('setup.otherManifest.cancel')}
                onConfirm={() => {
                    if (warned !== undefined) {
                        onChoose(warned);
                    }
                    setWarned(undefined);
                }}
            >
                <p>{t('setup.otherManifest.body')}</p>
            </ConfirmDialog>
        </>
    );
}

function AddressForm({
    onClose,
    onSubmit
}: {
    onClose: () => void;
    onSubmit: (url: string) => void;
}) {
    const { t } = useTranslation();
    const [address, setAddress] = useState('');
    const [invalid, setInvalid] = useState(false);

    return (
        <form
            noValidate
            className="flex flex-col gap-4"
            onSubmit={event => {
                event.preventDefault();
                const url = SettingsSchema.shape.manifestUrl.safeParse(address.trim());

                if (url.success && url.data !== null) {
                    onSubmit(url.data);
                } else {
                    setInvalid(true);
                }
            }}
        >
            <Field
                label={t('setup.otherManifest.address')}
                description={t('setup.otherManifest.addressNote')}
                error={invalid ? t('setup.otherManifest.addressError') : undefined}
            >
                <Input
                    type="url"
                    spellCheck={false}
                    value={address}
                    onChange={event => {
                        setAddress(event.target.value);
                        setInvalid(false);
                    }}
                />
            </Field>
            <DialogActions>
                <Button onClick={onClose}>{t('setup.otherManifest.cancel')}</Button>
                <Button variant="primary" type="submit" disabled={address.trim() === ''}>
                    {t('setup.otherManifest.continue')}
                </Button>
            </DialogActions>
        </form>
    );
}
