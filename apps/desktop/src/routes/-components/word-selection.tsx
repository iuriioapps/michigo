import type { WordSelection as WordSelectionInput } from '@michigo/core/schemas';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { SelectionBar } from '@/components/patterns/selection-bar';
import type { DataTableSelection } from '@/components/ui/data-table';
import { ConfirmDialog } from '@/components/ui/dialog';
import { useToastManager } from '@/components/ui/toast';
import { errorCode } from '@/lib/error-code';
import { orpc } from '@/lib/rpc';

import { useIsWordActionPending, useWordAction } from './use-word-action';
import { idOfWord } from './use-word-window';

type Kind = WordSelectionInput['kind'];

interface WordSelectionProps {
    /** What the table lists. */
    view: Pick<WordSelectionInput, 'scope' | 'known'>;
    selection: DataTableSelection;
    /** The rows of the view, on screen or not. */
    total: number;
    onClear: () => void;
    /** The action starts, and the selection goes. */
    onStart: () => void;
    /** Where the focus goes when the bar leaves. */
    getFocusTarget: () => HTMLElement | null;
}

interface Question {
    readonly kind: Kind;
    /** The words that change. */
    readonly ids: readonly number[];
    /** The selected rows that stay as they are. */
    readonly rest: number;
    /** What was selected. The question goes with it. */
    readonly selection: DataTableSelection | undefined;
}

/** A piece that is Unrecognized is no word yet, so no action reaches it. */
const idsOf = (rows: ReadonlySet<string>) => [...rows].map(idOfWord).filter(id => id !== undefined);

/** What the learner can do with the selected words. Each action first says how many words it changes. */
export function WordSelection({
    view,
    selection,
    total,
    onClear,
    onStart,
    getFocusTarget
}: WordSelectionProps) {
    const { t } = useTranslation();
    const toasts = useToastManager();
    const run = useWordAction();
    const isPending = useIsWordActionPending();
    // It stays while the dialog fades out.
    const [question, setQuestion] = useState<Question>();
    const count =
        selection.kind === 'ids' ? selection.ids.size : Math.max(0, total - selection.except.size);
    const preview = useMutation(
        orpc.words.preview.mutationOptions({
            // It only reads.
            meta: { refresh: false },
            onError: error => {
                toasts.add({
                    type: 'error',
                    title: t('errors.inline', { code: errorCode(error) })
                });
            }
        })
    );
    const ask = (kind: Kind) => () => {
        const words =
            selection.kind === 'ids'
                ? { ids: idsOf(selection.ids) }
                : { except: idsOf(selection.except) };

        preview.mutate(
            { ...view, kind, words },
            {
                onSuccess: ids => {
                    if (ids.length === 0) {
                        toasts.add({ title: t(`wordAction.nothing.${kind}`) });
                    } else {
                        const rest = Math.max(0, count - ids.length);

                        setQuestion({ kind, ids, rest, selection });
                    }
                }
            }
        );
    };
    const kind = question?.kind ?? 'known';
    const words = { count: question?.ids.length ?? 0 };

    return (
        <>
            {count === 0 ? null : (
                <SelectionBar
                    count={count}
                    allMatching={selection.kind === 'all' && selection.except.size === 0}
                    pending={isPending || preview.isPending}
                    onMarkKnown={ask('known')}
                    onMarkUnknown={ask('unknown')}
                    onDelete={ask('delete')}
                    onClearSelection={() => {
                        getFocusTarget()?.focus();
                        onClear();
                    }}
                />
            )}
            <ConfirmDialog
                open={question?.selection === selection}
                onClose={() => {
                    setQuestion(asked => asked && { ...asked, selection: undefined });
                }}
                // The bar is gone after the action started.
                finalFocus={() => (count === 0 ? getFocusTarget() : true)}
                tone={kind === 'delete' ? 'danger' : 'primary'}
                title={t(`wordAction.title.${kind}`, words)}
                confirmLabel={t(`wordAction.confirm.${kind}`, words)}
                cancelLabel={t('wordAction.cancel')}
                onConfirm={() => {
                    if (question !== undefined) {
                        run({ kind, ids: [...question.ids] });
                        onStart();
                    }
                }}
            >
                <p>{t(`wordAction.body.${kind}`, words)}</p>
                {question === undefined || question.rest === 0 ? null : (
                    <p>{t(`wordAction.rest.${kind}`, { count: question.rest })}</p>
                )}
            </ConfirmDialog>
        </>
    );
}
