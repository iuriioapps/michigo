import { Link, createFileRoute, getRouteApi } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useState } from 'react';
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

type Pending = { kind: SourcesTableItemKind; id: string; action: 'rename' | 'delete' } | undefined;

function SourcesTab() {
    const { t } = useTranslation();
    const { id: projectId, target } = project.useLoaderData();
    const [tree, setTree] = useState(
        () => projectSources[projectId] ?? { groups: [], ungrouped: [] }
    );
    const [newGroupOpen, setNewGroupOpen] = useState(false);
    const [pending, setPending] = useState<Pending>();
    const [alsoWords, setAlsoWords] = useState(false);

    const row = (source: FakeSource): SourcesTableSource => ({
        ...source,
        target,
        format: t(`sources.format.${source.format}`)
    });
    const allSources = [...tree.groups.flatMap(group => group.sources), ...tree.ungrouped];
    const pendingName =
        pending?.kind === 'group'
            ? tree.groups.find(group => group.id === pending.id)?.name
            : allSources.find(source => source.id === pending?.id)?.title;
    const pendingGroupSize =
        tree.groups.find(group => group.id === pending?.id)?.sources.length ?? 0;
    const close = () => {
        setPending(undefined);
        setAlsoWords(false);
    };

    return (
        <section aria-labelledby="sources-heading" className="flex min-h-0 flex-1 flex-col gap-3">
            <div className="flex items-center gap-2">
                <h2 id="sources-heading" className="flex-1">
                    {t('sources.heading')}
                </h2>
                <Button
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
                groups={tree.groups.map(group => ({
                    ...group,
                    target,
                    sources: group.sources.map(row)
                }))}
                ungrouped={tree.ungrouped.map(row)}
                empty={
                    <EmptyState
                        heading={t('sources.empty.heading')}
                        headingLevel={3}
                        description={t('sources.empty.description')}
                    />
                }
                renderSourceLink={(sourceId, props) => (
                    <Link
                        to="/projects/$projectId/sources/$sourceId"
                        params={{ projectId, sourceId }}
                        {...props}
                    />
                )}
                onCollapseChange={(groupId, collapsed) => {
                    setTree(current => ({
                        ...current,
                        groups: current.groups.map(group =>
                            group.id === groupId ? { ...group, collapsed } : group
                        )
                    }));
                }}
                onMoveSource={(sourceId, groupId, index) => {
                    setTree(current => moveSource(current, sourceId, groupId, index));
                }}
                onMoveGroup={(groupId, index) => {
                    setTree(current => moveGroup(current, groupId, index));
                }}
                // shortcut: no import yet; the Add Source slice opens its dialog from here.
                onImportHere={() => undefined}
                onDropFiles={() => undefined}
                onRename={(kind, id) => {
                    setPending({ kind, id, action: 'rename' });
                }}
                onDelete={(kind, id) => {
                    setPending({ kind, id, action: 'delete' });
                }}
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
                open={pending?.action === 'rename'}
                onClose={close}
                title={t('sources.rename')}
                initialName={pendingName}
                submitLabel={t('sources.save')}
                onSubmit={name => {
                    if (pending !== undefined) {
                        setTree(current => renameItem(current, pending.kind, pending.id, name));
                    }
                }}
            />
            <ConfirmDialog
                open={pending?.action === 'delete'}
                onClose={close}
                tone="danger"
                title={
                    <Trans
                        i18nKey={
                            pending?.kind === 'group'
                                ? 'sources.deleteGroup.title'
                                : 'sources.deleteSource.title'
                        }
                        values={{ name: pendingName }}
                        components={{ name: <span lang={textLang(pendingName ?? '')} /> }}
                    />
                }
                confirmLabel={
                    pending?.kind === 'group'
                        ? t('sources.deleteGroup.confirm')
                        : t('sources.deleteSource.confirm')
                }
                cancelLabel={t('sources.cancel')}
                onConfirm={() => {
                    if (pending !== undefined) {
                        setTree(current => removeItem(current, pending.kind, pending.id));
                    }
                    close();
                }}
            >
                {pending?.kind === 'group' ? (
                    <p>{t('sources.deleteGroup.body', { count: pendingGroupSize })}</p>
                ) : (
                    <>
                        <p>{t('sources.deleteSource.body')}</p>
                        <label className="flex items-start gap-2">
                            <Checkbox checked={alsoWords} onCheckedChange={setAlsoWords} />
                            {t('sources.deleteSource.alsoWords', { count: 31 })}
                        </label>
                    </>
                )}
            </ConfirmDialog>
        </section>
    );
}
