import { type Settings, SettingsSchema } from '@michigo/core/schemas';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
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
import { orpc } from '@/lib/rpc';
import { useOpening } from '@/lib/use-opening';

/** Saves settings, and shows them at once. A failure puts the old ones back and says so. */
function useSaveSettings() {
    const { t } = useTranslation();
    const toasts = useToastManager();
    const queryClient = useQueryClient();
    const { queryKey } = orpc.settings.get.queryOptions();

    return useMutation(
        orpc.settings.set.mutationOptions({
            // One after another, so the last choice wins.
            scope: { id: 'settings' },
            onMutate: async changes => {
                await queryClient.cancelQueries({ queryKey });
                queryClient.setQueryData<Settings>(
                    queryKey,
                    current => current && { ...current, ...changes }
                );
            },
            onError: error => {
                toasts.add({
                    title: t('errors.inline', { code: errorCode(error) }),
                    type: 'error'
                });
                void queryClient.invalidateQueries({ queryKey });
            }
        })
    );
}

/**
 * The optional half of the first start: the Manifest, and which of its Reference data to download.
 * shortcut: the choice is stored only, until the Reference data feature downloads it.
 */
export function SetupReference() {
    const { t } = useTranslation();
    const headingId = useId();
    const toasts = useToastManager();
    const settings = useQuery(orpc.settings.get.queryOptions());
    const manifest = useQuery(orpc.manifest.get.queryOptions());
    const save = useSaveSettings();
    const [dialogOpen, setDialogOpen] = useState(false);
    const skipped = settings.data?.skippedReferenceData ?? [];
    const failure = settings.error ?? manifest.error;
    const { problem, items = [], own = true, url } = manifest.data ?? {};
    const chooseManifest = (manifestUrl: string | null) => {
        save.mutate(
            { manifestUrl },
            {
                onSuccess: () => {
                    toasts.add({ title: t('setup.manifestChosen') });
                }
            }
        );
    };

    return (
        <section
            aria-labelledby={headingId}
            className="flex flex-col gap-4 overflow-y-auto border-l border-base bg-surface px-12 pb-10"
        >
            <div className="titlebar-drag sticky top-0 z-1 h-(--titlebar-inset) shrink-0 bg-surface" />
            <div className="mt-8 flex items-baseline gap-2">
                <h2 id={headingId}>{t('setup.reference')}</h2>
                <Meta>{t('setup.optional')}</Meta>
            </div>
            <p className="text-sm text-muted">{t('setup.referenceNote')}</p>
            {problem === undefined ? null : (
                <Banner tone="warn">
                    {problem === 'manifest.newer'
                        ? t('setup.manifestNewer')
                        : t('setup.manifestUnreachable')}
                </Banner>
            )}
            {failure === null ? null : (
                <Banner tone="error">{t('errors.inline', { code: errorCode(failure) })}</Banner>
            )}
            <div className="flex flex-wrap items-center gap-3 text-sm">
                <span className="text-muted">{t('setup.manifest')}</span>
                <code className="min-w-40 flex-1 truncate font-mono" title={url}>
                    {url}
                </code>
                {own ? null : (
                    <Button
                        size="sm"
                        aria-disabled={save.isPending || undefined}
                        onClick={() => {
                            if (!save.isPending) {
                                chooseManifest(null);
                            }
                        }}
                    >
                        {t('setup.resetManifest')}
                    </Button>
                )}
                <Button
                    size="sm"
                    onClick={() => {
                        setDialogOpen(true);
                    }}
                >
                    {t('setup.anotherManifest')}
                </Button>
            </div>
            {manifest.data !== undefined && items.length === 0 ? (
                <p className="text-sm text-muted">{t('setup.noItems')}</p>
            ) : null}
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
                                        onCheckedChange={checked => {
                                            const others = skipped.filter(id => id !== item.id);
                                            save.mutate({
                                                skippedReferenceData: checked
                                                    ? others
                                                    : [...others, item.id]
                                            });
                                        }}
                                    />
                                </TableCell>
                                <TableCell>{item.title}</TableCell>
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
                                <TableCell className="text-sm">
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
                onChoose={chooseManifest}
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
