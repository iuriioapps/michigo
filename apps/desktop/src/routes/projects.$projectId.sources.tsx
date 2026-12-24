import { Link, createFileRoute, getRouteApi } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { NameDialog } from '@/components/features/name-dialog';
import { AddSourceDialog } from './-components/add-source-dialog';
import {
    SourcesTable,
    type SourcesTableItemKind,
    type SourcesTableSource
} from '@/components/patterns/sources-table';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { ConfirmDialog } from '@/components/ui/dialog';
import { projectSources, type FakeSource } from '@/fake/sources';
import { textLang } from '@/lib/lang';

import { NoSources } from './-components/no-sources';
import { ProjectSources } from './-components/project-sources';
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

function SourcesTab() {
    const { id } = project.useLoaderData();

    return projectSources[id] === undefined ? <ProjectSources /> : <SampleSources />;
}

/**
 * The sample Projects of the screenshots, which main does not know.
 * shortcut: their Sources live in this page, until the captures run on stored Projects.
 */
function SampleSources() {
    const { t } = useTranslation();
    const headingId = useId();
    const { id: projectId, name: projectName, target } = project.useLoaderData();
    const [tree, setTree] = useState(
        () => projectSources[projectId] ?? { groups: [], ungrouped: [] }
    );
    const [newGroupOpen, setNewGroupOpen] = useState(false);
    // The group is kept while the dialog fades out.
    const [importTo, setImportTo] = useState<{
        open: boolean;
        group?: string;
        files?: readonly File[];
        folders?: number;
    }>({ open: false });
    const importInto = (groupId: string, files?: readonly File[], folders?: number) => {
        setImportTo({
            open: true,
            group: tree.groups.find(group => group.id === groupId)?.name,
            files,
            folders
        });
    };
    const [dialog, setDialog] = useState<'rename' | 'delete'>();
    const [pending, setPending] = useState<Pending>();
    // shortcut: nothing reads this yet, until Delete deletes for real (#175).
    const [alsoWords, setAlsoWords] = useState(false);
    // After a delete the row and its menu button are gone, so focus lands on New group instead.
    const newGroupRef = useRef<HTMLButtonElement>(null);
    const deleted = useRef(false);

    const row = (source: FakeSource): SourcesTableSource => ({
        ...source,
        target,
        format: t(`sources.format.${source.format}`)
    });
    const open = (action: 'rename' | 'delete', kind: SourcesTableItemKind, id: string) => {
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
    };
    const close = () => {
        setDialog(undefined);
    };
    const named = { name: <span lang={textLang(pending?.name ?? '')} /> };
    const isGroup = pending?.kind === 'group';

    return (
        <section aria-labelledby={headingId} className="flex min-h-0 flex-1 flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
                <h2 id={headingId} className="flex-1 text-sm font-medium whitespace-nowrap">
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
                <Button
                    size="sm"
                    variant="primary"
                    onClick={() => {
                        setImportTo({ open: true });
                    }}
                >
                    {t('sources.import')}
                </Button>
            </div>

            <SourcesTable
                className="min-h-60 flex-1"
                groups={tree.groups.map(group => ({
                    ...group,
                    target,
                    sources: group.sources.map(row)
                }))}
                ungrouped={tree.ungrouped.map(row)}
                empty={<NoSources />}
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
                onImportHere={groupId => {
                    importInto(groupId);
                }}
                // shortcut: only the names and sizes of dropped files are read; the preview shows
                // the fixture files.
                onDropFiles={(groupId, files, folders) => {
                    importInto(groupId, files, folders);
                }}
                onRename={(kind, id) => {
                    open('rename', kind, id);
                }}
                onDelete={(kind, id) => {
                    open('delete', kind, id);
                }}
            />

            <AddSourceDialog
                open={importTo.open}
                onClose={() => {
                    setImportTo(current => ({ ...current, open: false }));
                }}
                project={projectName}
                group={importTo.group}
                files={importTo.files}
                folders={importTo.folders}
                onPaste={async () => undefined}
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
