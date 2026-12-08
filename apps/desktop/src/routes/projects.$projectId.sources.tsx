import { Link, createFileRoute, getRouteApi } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useCallback, useMemo, useRef, useState, type ComponentProps } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { NameDialog } from '@/components/name-dialog';
import {
    SourcesTable,
    type SourcesTableItemKind,
    type SourcesTableSource
} from '@/components/patterns/sources-table';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { ConfirmDialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { projectSources, type FakeSource } from '@/fake/sources';
import { textLang } from '@/lib/lang';

import {
    addGroup,
    moveGroup,
    moveSource,
    removeItem,
    renameItem
} from './-components/sources-order';

export const Route = createFileRoute('/projects/$projectId/sources')({ component: SourcesTab });

const project = getRouteApi('/projects/$projectId');

/** What a Rename or Delete dialog is about, kept while the dialog fades out. */
interface Pending {
    kind: SourcesTableItemKind;
    id: string;
    name: string;
    /** The Sources of a group. */
    size: number;
    /** Words that only this Source holds. */
    orphanWords: number;
}

const noop = () => undefined;

function SourcesTab() {
    const { t } = useTranslation();
    const { id: projectId, target } = project.useLoaderData();
    const [tree, setTree] = useState(
        () => projectSources[projectId] ?? { groups: [], ungrouped: [] }
    );
    const [newGroupOpen, setNewGroupOpen] = useState(false);
    const [dialog, setDialog] = useState<'rename' | 'delete'>();
    const [pending, setPending] = useState<Pending>();
    const [alsoWords, setAlsoWords] = useState(false);
    // After a delete the row and its menu button are gone, so focus lands on New group instead.
    const newGroupRef = useRef<HTMLButtonElement>(null);
    const deleted = useRef(false);

    // The table rebuilds its cells when a prop changes identity, which would replace the row
    // menu buttons that focus returns to, so every prop it gets is memoized.
    const tableItems = useMemo(() => {
        const row = (source: FakeSource): SourcesTableSource => ({
            ...source,
            target,
            format: t(`sources.format.${source.format}`)
        });

        return {
            groups: tree.groups.map(group => ({
                ...group,
                target,
                sources: group.sources.map(row)
            })),
            ungrouped: tree.ungrouped.map(row)
        };
    }, [tree, target, t]);
    const renderSourceLink = useCallback(
        (sourceId: string, props: ComponentProps<'a'>) => (
            <Link
                to="/projects/$projectId/sources/$sourceId"
                params={{ projectId, sourceId }}
                {...props}
            />
        ),
        [projectId]
    );
    const open = useCallback(
        (action: 'rename' | 'delete', kind: SourcesTableItemKind, id: string) => {
            const group = tree.groups.find(candidate => candidate.id === id);
            const source = [
                ...tree.groups.flatMap(candidate => candidate.sources),
                ...tree.ungrouped
            ].find(candidate => candidate.id === id);

            setPending({
                kind,
                id,
                name: (kind === 'group' ? group?.name : source?.title) ?? '',
                size: group?.sources.length ?? 0,
                orphanWords: source?.orphanWords ?? 0
            });
            setAlsoWords(false);
            deleted.current = false;
            setDialog(action);
        },
        [tree]
    );
    const onRename = useCallback(
        (kind: SourcesTableItemKind, id: string) => {
            open('rename', kind, id);
        },
        [open]
    );
    const onDelete = useCallback(
        (kind: SourcesTableItemKind, id: string) => {
            open('delete', kind, id);
        },
        [open]
    );
    const onCollapseChange = useCallback((groupId: string, collapsed: boolean) => {
        setTree(current => ({
            ...current,
            groups: current.groups.map(group =>
                group.id === groupId ? { ...group, collapsed } : group
            )
        }));
    }, []);
    const onMoveSource = useCallback((sourceId: string, groupId: string | null, index: number) => {
        setTree(current => moveSource(current, sourceId, groupId, index));
    }, []);
    const onMoveGroup = useCallback((groupId: string, index: number) => {
        setTree(current => moveGroup(current, groupId, index));
    }, []);
    const close = () => {
        setDialog(undefined);
    };
    const named = { name: <span lang={textLang(pending?.name ?? '')} /> };
    const empty = useMemo(
        () => (
            <EmptyState
                heading={t('sources.empty.heading')}
                headingLevel={3}
                description={t('sources.empty.description')}
            />
        ),
        [t]
    );
    const isGroup = pending?.kind === 'group';

    return (
        <section aria-labelledby="sources-heading" className="flex min-h-0 flex-1 flex-col gap-3">
            <div className="flex items-center gap-2">
                <h2 id="sources-heading" className="flex-1 text-[13px] font-medium">
                    {t('sources.heading')}
                </h2>
                <Button
                    ref={newGroupRef}
                    size="sm"
                    onClick={() => {
                        setNewGroupOpen(true);
                    }}
                >
                    <Plus />
                    {t('sources.newGroup')}
                </Button>
            </div>

            <SourcesTable
                className="min-h-0 flex-1"
                groups={tableItems.groups}
                ungrouped={tableItems.ungrouped}
                empty={empty}
                renderSourceLink={renderSourceLink}
                onCollapseChange={onCollapseChange}
                onMoveSource={onMoveSource}
                onMoveGroup={onMoveGroup}
                // shortcut: no import yet, until the Add Source slice opens its dialog from here.
                onImportHere={noop}
                onDropFiles={noop}
                onRename={onRename}
                onDelete={onDelete}
            />

            <NameDialog
                open={newGroupOpen}
                onClose={() => {
                    setNewGroupOpen(false);
                }}
                title={t('sources.newGroup')}
                submitLabel={t('sources.createGroup')}
                onSubmit={name => {
                    setTree(current => addGroup(current, name));
                }}
            />
            <NameDialog
                open={dialog === 'rename'}
                onClose={close}
                title={isGroup ? t('sources.renameGroup') : t('sources.renameSource')}
                initialName={pending?.name}
                submitLabel={t('sources.save')}
                onSubmit={name => {
                    if (pending !== undefined) {
                        setTree(current => renameItem(current, pending.kind, pending.id, name));
                    }
                }}
            />
            <ConfirmDialog
                open={dialog === 'delete'}
                onClose={close}
                // After a delete the row is gone, so focus goes to New group; otherwise to the opener.
                finalFocus={() => (deleted.current ? newGroupRef.current : true)}
                tone="danger"
                title={
                    <Trans
                        i18nKey={
                            isGroup ? 'sources.deleteGroup.title' : 'sources.deleteSource.title'
                        }
                        values={{ name: pending?.name }}
                        components={named}
                    />
                }
                confirmLabel={
                    isGroup ? t('sources.deleteGroup.confirm') : t('sources.deleteSource.confirm')
                }
                cancelLabel={t('sources.cancel')}
                onConfirm={() => {
                    if (pending !== undefined) {
                        setTree(current => removeItem(current, pending.kind, pending.id));
                        deleted.current = true;
                    }
                    close();
                }}
            >
                {isGroup ? (
                    <p>
                        {pending.size === 0
                            ? t('sources.deleteGroup.empty')
                            : t('sources.deleteGroup.body', { count: pending.size })}
                    </p>
                ) : (
                    <>
                        <p>{t('sources.deleteSource.body')}</p>
                        {pending === undefined || pending.orphanWords === 0 ? null : (
                            <label className="flex items-start gap-2">
                                <Checkbox checked={alsoWords} onCheckedChange={setAlsoWords} />
                                {t('sources.deleteSource.alsoWords', {
                                    count: pending.orphanWords
                                })}
                            </label>
                        )}
                    </>
                )}
            </ConfirmDialog>
        </section>
    );
}
