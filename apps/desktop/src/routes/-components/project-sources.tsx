import { SOURCE_TITLE_MAX_LENGTH, type Source } from '@michigo/core/schemas';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link, getRouteApi } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { LoadError } from '@/components/features/load-error';
import { NameDialog } from '@/components/features/name-dialog';
import { SourcesTable, type SourcesTableItemKind } from '@/components/patterns/sources-table';
import { Button } from '@/components/ui/button';
import { droppedFiles } from '@/lib/dropped-files';
import { orpc } from '@/lib/rpc';

import { AddSourceDialog } from './add-source-dialog';
import { NoSources } from './no-sources';
import { DeleteGroupDialog, DeleteSourceDialog, RenameSourceDialog } from './source-dialogs';
import { formatKey } from './source-format';
import { useArrange } from './use-arrange';
import { useFileImport } from './use-file-import';

const project = getRouteApi('/projects/$projectId');

/** The Sources tab of a stored Project. */
export function ProjectSources() {
    const { t } = useTranslation();
    const headingId = useId();
    const { id: projectId, name, target } = project.useLoaderData();
    const input = { projectId };
    const list = useQuery(orpc.sources.list.queryOptions({ input }));
    const grouped = useQuery(orpc.groups.list.queryOptions({ input }));
    const counted = useQuery(orpc.coverage.inProject.queryOptions({ input }));
    const counts = new Map(counted.data?.map(count => [count.id, count]));
    const groups = grouped.data ?? [];
    const sources = list.data ?? [];
    const arrange = useArrange(projectId);
    const create = useMutation(orpc.sources.create.mutationOptions());

    // The group stays while the dialog fades out.
    const [addTo, setAddTo] = useState<{ open: boolean; groupId?: string }>({ open: false });
    const addOpen = addTo.open;
    const closeAdd = () => {
        setAddTo(current => ({ ...current, open: false }));
    };
    const fileImport = useFileImport(projectId, closeAdd);
    const openAdd = (groupId?: string) => {
        fileImport.clearRefusal();
        setAddTo({ open: true, groupId });
    };
    const receive = (files: File[], folders: number, groupId?: string) => {
        setAddTo({ open: true, groupId });
        fileImport.receive(files, folders, groupId);
    };
    const [over, setOver] = useState(false);

    const [newGroupOpen, setNewGroupOpen] = useState(false);
    const [dialog, setDialog] = useState<'rename' | 'delete'>();
    // What the open dialog is about. It stays while the dialog fades out.
    const [item, setItem] = useState({ kind: 'source', id: '', title: '', size: 0 });
    const isGroup = item.kind === 'group';
    const openDialog =
        (action: 'rename' | 'delete') => (kind: SourcesTableItemKind, id: string) => {
            const title =
                kind === 'group'
                    ? groups.find(group => group.id === id)?.name
                    : sources.find(source => source.id === id)?.title;

            deleted.current = false;
            setItem({
                kind,
                id,
                title: title ?? '',
                size: sources.filter(({ groupId }) => groupId === id).length
            });
            setDialog(action);
        };
    const closeDialog = () => {
        setDialog(undefined);
    };
    const createGroup = useMutation(orpc.groups.create.mutationOptions());
    const renameGroup = useMutation(orpc.groups.rename.mutationOptions());
    // After a delete the row and its menu button are gone, so the focus lands on New group.
    const newGroupRef = useRef<HTMLButtonElement>(null);
    const deleted = useRef(false);
    const onDeleted = () => {
        deleted.current = true;
    };
    const finalFocus = () => (deleted.current ? newGroupRef.current : true);

    const countsOf = (id: string) => {
        const count = counts.get(id);

        return count === undefined
            ? { target }
            : {
                  target: count.target,
                  words: count.words,
                  unknown: count.words - count.knownWords,
                  coverage: count.percent,
                  gapWords: count.gapWords
              };
    };
    const row = (source: Source) => ({
        id: source.id,
        title: source.title,
        format: t(`sources.format.${formatKey(source)}`),
        ...countsOf(source.id)
    });
    // A list that could not be read again is not empty.
    const unread = [list, grouped].some(({ isError, data }) => isError && !data?.length);

    return (
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- a drop is a shortcut; Import does the same from the keyboard.
        <section
            aria-labelledby={headingId}
            data-over={over || undefined}
            className={
                'flex min-h-0 flex-1 flex-col gap-3 rounded-md outline-offset-8 ' +
                'data-over:outline-2 data-over:outline-primary data-over:outline-dashed'
            }
            // The same as Import and a drop in its dialog.
            onDragOver={event => {
                if (!addOpen && event.dataTransfer.types.includes('Files')) {
                    // A group row that takes the file has its own mark, and prevented the default before.
                    setOver(!event.isDefaultPrevented());
                    event.preventDefault();
                }
            }}
            onDragLeave={event => {
                const into = event.relatedTarget;

                if (!(into instanceof Node && event.currentTarget.contains(into))) {
                    setOver(false);
                }
            }}
            onDrop={event => {
                const { files, folders } = droppedFiles(event.dataTransfer.items);

                setOver(false);
                // React hands on what happens in the dialog too, although it is not on this part of the page.
                if (!addOpen && !event.isDefaultPrevented() && files.length + folders > 0) {
                    event.preventDefault();
                    receive(files, folders);
                }
            }}
        >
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
                        openAdd();
                    }}
                >
                    {t('sources.import')}
                </Button>
            </div>
            <LoadError query={[list, grouped, counted]} />
            {unread ? null : (
                <SourcesTable
                    className="min-h-60 flex-1"
                    loading={list.isPending || grouped.isPending}
                    groups={groups.map(group => ({
                        ...group,
                        ...countsOf(group.id),
                        sources: sources.filter(({ groupId }) => groupId === group.id).map(row)
                    }))}
                    // With those of a group that was deleted between the two reads.
                    ungrouped={sources
                        .filter(({ groupId }) => !groups.some(({ id }) => id === groupId))
                        .map(row)}
                    empty={<NoSources />}
                    renderSourceLink={(sourceId, props) => (
                        <Link
                            to="/projects/$projectId/sources/$sourceId"
                            params={{ projectId, sourceId }}
                            {...props}
                        />
                    )}
                    onCollapseChange={(id, collapsed) => {
                        arrange.collapse({ id, collapsed });
                    }}
                    onMoveSource={(id, groupId, index) => {
                        arrange.moveSource({ id, groupId, index });
                    }}
                    onMoveGroup={(id, index) => {
                        arrange.moveGroup({ id, index });
                    }}
                    onImportHere={openAdd}
                    onDropFiles={(groupId, files, folders) => {
                        receive(files, folders, groupId);
                    }}
                    onRename={openDialog('rename')}
                    onDelete={openDialog('delete')}
                />
            )}
            <AddSourceDialog
                open={addOpen}
                onClose={closeAdd}
                project={name}
                group={groups.find(({ id }) => id === addTo.groupId)?.name}
                fileImport={{
                    ...fileImport,
                    receive: (files, folders) => {
                        fileImport.receive(files, folders, addTo.groupId);
                    }
                }}
                onPaste={source => create.mutateAsync({ projectId, ...source })}
            />
            <NameDialog
                open={newGroupOpen}
                onClose={() => {
                    setNewGroupOpen(false);
                }}
                title={t('sources.newGroup')}
                maxLength={SOURCE_TITLE_MAX_LENGTH}
                submitLabel={t('sources.createGroup')}
                onSubmit={groupName => createGroup.mutateAsync({ projectId, name: groupName })}
            />
            <RenameSourceDialog
                open={dialog === 'rename' && !isGroup}
                onClose={closeDialog}
                source={item}
            />
            <NameDialog
                open={dialog === 'rename' && isGroup}
                onClose={closeDialog}
                title={t('sources.renameGroup')}
                initialName={item.title}
                maxLength={SOURCE_TITLE_MAX_LENGTH}
                submitLabel={t('sources.save')}
                onSubmit={groupName => renameGroup.mutateAsync({ id: item.id, name: groupName })}
            />
            <DeleteSourceDialog
                open={dialog === 'delete' && !isGroup}
                onClose={closeDialog}
                source={item}
                onDeleted={onDeleted}
                finalFocus={finalFocus}
            />
            <DeleteGroupDialog
                open={dialog === 'delete' && isGroup}
                onClose={closeDialog}
                group={item}
                onDeleted={onDeleted}
                finalFocus={finalFocus}
            />
        </section>
    );
}
