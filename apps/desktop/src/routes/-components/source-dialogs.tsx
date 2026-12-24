import { SOURCE_TITLE_MAX_LENGTH, type Source } from '@michigo/core/schemas';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { LoadError } from '@/components/features/load-error';
import { NameDialog } from '@/components/features/name-dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { ConfirmDialog, type ConfirmDialogProps } from '@/components/ui/dialog';
import { errorCode } from '@/lib/error-code';
import { textLang } from '@/lib/lang';
import { orpc } from '@/lib/rpc';
import { useOpening } from '@/lib/use-opening';

interface SourceDialogProps {
    open: boolean;
    onClose: () => void;
    source: Pick<Source, 'id' | 'title'>;
}

interface DeletedProps {
    /** Runs after the lists are read again. */
    onDeleted: () => void;
    finalFocus?: ConfirmDialogProps['finalFocus'];
}

/** Gives a stored Source a new title. */
export function RenameSourceDialog({ open, onClose, source }: SourceDialogProps) {
    const { t } = useTranslation();
    const rename = useMutation(orpc.sources.rename.mutationOptions());

    return (
        <NameDialog
            open={open}
            onClose={onClose}
            title={t('sources.renameSource')}
            initialName={source.title}
            maxLength={SOURCE_TITLE_MAX_LENGTH}
            submitLabel={t('sources.save')}
            onSubmit={title => rename.mutateAsync({ id: source.id, title })}
        />
    );
}

/** Deletes a stored Source, and on request the untouched words that only it has. */
export function DeleteSourceDialog({
    open,
    onClose,
    source,
    onDeleted,
    finalFocus
}: SourceDialogProps & DeletedProps) {
    const { t } = useTranslation();
    const remove = useMutation(orpc.sources.delete.mutationOptions());
    const untouched = useQuery(
        orpc.sources.untouchedWords.queryOptions({
            input: { id: source.id },
            // A Source that is gone has no number.
            enabled: open && !remove.isPending && !remove.isSuccess
        })
    );
    // The opening it was ticked in, so each one starts unticked.
    const [ticked, setTicked] = useState<number>();
    const opening = useOpening(open);
    const count = untouched.data ?? 0;
    const alsoWords = ticked === opening && count > 0;
    const close = () => {
        remove.reset();
        onClose();
    };

    return (
        <ConfirmDialog
            open={open}
            onClose={close}
            finalFocus={finalFocus}
            tone="danger"
            title={
                <Trans
                    i18nKey="sources.deleteSource.title"
                    values={{ name: source.title }}
                    components={{ name: <span lang={textLang(source.title)} /> }}
                />
            }
            confirmLabel={t('sources.deleteSource.confirm')}
            cancelLabel={t('sources.cancel')}
            pending={remove.isPending}
            pendingLabel={t('sources.deleting')}
            onConfirm={() => {
                remove.mutate(
                    { id: source.id, untouchedWords: alsoWords },
                    {
                        onSuccess: () => {
                            onDeleted();
                            close();
                        }
                    }
                );
            }}
        >
            <p>
                {alsoWords
                    ? t('sources.deleteSource.bodyLoses', { count })
                    : t('sources.deleteSource.body')}
            </p>
            {remove.isError ? null : <LoadError query={untouched} />}
            {untouched.isPending || count > 0 ? (
                <label className="flex items-start gap-2">
                    <Checkbox
                        checked={alsoWords}
                        disabled={remove.isPending || untouched.isPending}
                        onCheckedChange={on => {
                            setTicked(on ? opening : undefined);
                        }}
                    />
                    {untouched.isPending
                        ? t('projectSettings.alsoWordsPending')
                        : t('sources.deleteSource.alsoWords', { count })}
                </label>
            ) : null}
            <Failure error={remove.error} />
        </ConfirmDialog>
    );
}

/** Deletes a stored group. Its Sources stay. */
export function DeleteGroupDialog({
    open,
    onClose,
    group,
    onDeleted,
    finalFocus
}: Pick<SourceDialogProps, 'open' | 'onClose'> &
    DeletedProps & {
        /** With the number of its Sources. */
        group: { id: string; title: string; size: number };
    }) {
    const { t } = useTranslation();
    const remove = useMutation(orpc.groups.delete.mutationOptions());
    const close = () => {
        remove.reset();
        onClose();
    };

    return (
        <ConfirmDialog
            open={open}
            onClose={close}
            finalFocus={finalFocus}
            tone="danger"
            title={
                <Trans
                    i18nKey="sources.deleteGroup.title"
                    values={{ name: group.title }}
                    components={{ name: <span lang={textLang(group.title)} /> }}
                />
            }
            confirmLabel={t('sources.deleteGroup.confirm')}
            cancelLabel={t('sources.cancel')}
            pending={remove.isPending}
            pendingLabel={t('sources.deleting')}
            onConfirm={() => {
                remove.mutate(
                    { id: group.id },
                    {
                        onSuccess: () => {
                            onDeleted();
                            close();
                        }
                    }
                );
            }}
        >
            <p>
                {group.size === 0
                    ? t('sources.deleteGroup.empty')
                    : t('sources.deleteGroup.body', { count: group.size })}
            </p>
            <Failure error={remove.error} />
        </ConfirmDialog>
    );
}

function Failure({ error }: { error: Error | null }) {
    const { t } = useTranslation();

    return error === null ? null : (
        <p role="alert" className="text-danger">
            {t('errors.inline', { code: errorCode(error) })}
        </p>
    );
}
