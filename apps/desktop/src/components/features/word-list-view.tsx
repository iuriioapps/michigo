import { Download, Plus } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { AddWordDialog } from '@/components/features/add-word-dialog';
import { NameDialog } from '@/components/features/name-dialog';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { useToastManager } from '@/components/ui/toast';
import { WordView } from '@/components/features/word-view';
import type { FakeList } from '@/fake/lists';
import type { FakeWordRow } from '@/fake/words';
import { textLang } from '@/lib/lang';

import { useListName } from './word-list-nav';

/**
 * One Word List: its name and actions over its words in the word view.
 * shortcut: Rename, Delete and Add word only confirm, until the Word List feature writes to main.
 */
export function WordListView({
    list,
    rows: allRows,
    owner,
    view,
    onDeleted
}: {
    list: FakeList;
    /** The list's words with their counts. */
    rows: readonly FakeWordRow[];
    /** The Project that owns the list, named beside it on the global screen. */
    owner?: string;
    view: 'wordList' | 'projectList';
    /** Where the page goes once the list is deleted. */
    onDeleted: () => void;
}) {
    const { t } = useTranslation();
    const toasts = useToastManager();
    const name = useListName()(list);
    const [dialog, setDialog] = useState<'add' | 'rename' | 'delete'>();
    // Words taken out of each list, kept per list while the page stays open.
    const [removed, setRemoved] = useState<ReadonlyMap<string, ReadonlySet<string>>>(new Map());
    const gone = removed.get(list.id);
    const rows = gone === undefined ? allRows : allRows.filter(row => !gone.has(row.id));
    // After Delete the page shows another list, so focus goes to its heading.
    const heading = useRef<HTMLHeadingElement>(null);
    const deleted = useRef(false);
    const builtIn = list.kind !== 'custom';
    const reasonId = useId();
    const close = () => {
        setDialog(undefined);
    };

    return (
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
            <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
                <div className="flex min-w-60 flex-1 flex-col gap-1">
                    <h2 ref={heading} tabIndex={-1} lang={textLang(name)}>
                        {name}
                    </h2>
                    {owner === undefined && list.kind === 'custom' ? null : (
                        <p className="flex flex-wrap gap-x-2 text-sm text-muted">
                            {owner === undefined ? null : (
                                <span lang={textLang(owner)} className="text-heading">
                                    {owner}
                                </span>
                            )}
                            {list.kind === 'custom' ? null : (
                                <span>{t(`lists.about.${list.kind}`)}</span>
                            )}
                        </p>
                    )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <Button
                        size="sm"
                        onClick={() => {
                            setDialog('add');
                        }}
                    >
                        <Plus />
                        {t('lists.addWord')}
                    </Button>
                    <Button
                        size="sm"
                        onClick={() => {
                            toasts.add({ title: t('wordView.exported', { count: rows.length }) });
                        }}
                    >
                        <Download />
                        {t('lists.export')}
                    </Button>
                    {/* A built-in list keeps its name and stays; aria-disabled keeps the reason reachable. */}
                    <Button
                        size="sm"
                        aria-disabled={builtIn || undefined}
                        aria-describedby={builtIn ? reasonId : undefined}
                        onClick={() => {
                            if (!builtIn) {
                                setDialog('rename');
                            }
                        }}
                    >
                        {t('lists.rename')}
                    </Button>
                    <Button
                        size="sm"
                        variant="danger"
                        aria-disabled={builtIn || undefined}
                        aria-describedby={builtIn ? reasonId : undefined}
                        onClick={() => {
                            if (!builtIn) {
                                deleted.current = false;
                                setDialog('delete');
                            }
                        }}
                    >
                        {t('lists.delete')}
                    </Button>
                    {builtIn ? (
                        <span id={reasonId} className="sr-only">
                            {t('lists.builtInReason')}
                        </span>
                    ) : null}
                </div>
            </div>
            <WordView
                // Keyed by the list, so each list opens with its own view state.
                key={list.id}
                // The header has Export CSV, so the bar leaves it out.
                exportable={false}
                onRemoveFromList={ids => {
                    setRemoved(current =>
                        new Map(current).set(
                            list.id,
                            new Set([...(current.get(list.id) ?? []), ...ids])
                        )
                    );
                }}
                view={view}
                rows={rows}
                defaultKnown="all"
                defaultSort={{ id: 'word', desc: false }}
                properties={['partOfSpeech', 'kind', 'jlpt', 'frequency']}
                actions={['removeFromList', 'markKnown', 'addToWordList', 'addToCardQueue']}
                onAddWord={() => {
                    setDialog('add');
                }}
            />
            <AddWordDialog
                open={dialog === 'add'}
                onClose={close}
                list={name}
                onAdd={texts => {
                    toasts.add({
                        title: t('addWord.added', { count: texts.length }),
                        type: 'success'
                    });
                }}
            />
            <NameDialog
                open={dialog === 'rename'}
                onClose={close}
                title={t('lists.renameTitle')}
                initialName={name}
                submitLabel={t('lists.save')}
                onSubmit={() => {
                    toasts.add({ title: t('lists.renamed'), type: 'success' });
                }}
            />
            <ConfirmDialog
                open={dialog === 'delete'}
                onClose={close}
                tone="danger"
                title={
                    <Trans
                        i18nKey="lists.deleteTitle"
                        values={{ name }}
                        components={{ name: <span lang={textLang(name)} /> }}
                    />
                }
                confirmLabel={t('lists.delete')}
                cancelLabel={t('lists.cancel')}
                finalFocus={() => (deleted.current ? heading.current : true)}
                onConfirm={() => {
                    deleted.current = true;
                    close();
                    onDeleted();
                }}
            >
                <p>{t('lists.deleteBody', { count: rows.length })}</p>
            </ConfirmDialog>
        </div>
    );
}
