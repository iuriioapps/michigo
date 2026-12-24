import type { Source } from '@michigo/core/schemas';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link, getRouteApi } from '@tanstack/react-router';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { LoadError } from '@/components/features/load-error';
import { SourcesTable } from '@/components/patterns/sources-table';
import { Button } from '@/components/ui/button';
import { droppedFiles } from '@/lib/dropped-files';
import { orpc } from '@/lib/rpc';

import { AddSourceDialog } from './add-source-dialog';
import { NoSources } from './no-sources';
import { useFileImport } from './use-file-import';

const none = () => undefined;
const project = getRouteApi('/projects/$projectId');

/**
 * The Sources tab of a stored Project.
 * shortcut: the rows have no menu and no drag, until groups are stored (#175).
 */
export function ProjectSources() {
    const { t } = useTranslation();
    const headingId = useId();
    const { id: projectId, name, target } = project.useLoaderData();
    const [addOpen, setAddOpen] = useState(false);
    const list = useQuery(orpc.sources.list.queryOptions({ input: { projectId } }));
    const counted = useQuery(orpc.coverage.inProject.queryOptions({ input: { projectId } }));
    const counts = new Map(counted.data?.map(count => [count.id, count]));
    const create = useMutation(orpc.sources.create.mutationOptions());
    const fileImport = useFileImport(projectId, () => {
        setAddOpen(false);
    });
    const [over, setOver] = useState(false);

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
                    event.preventDefault();
                    setOver(true);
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
                if (!addOpen && files.length + folders > 0) {
                    event.preventDefault();
                    setAddOpen(true);
                    fileImport.receive(files, folders);
                }
            }}
        >
            <div className="flex flex-wrap items-center gap-2">
                <h2 id={headingId} className="flex-1 text-sm font-medium whitespace-nowrap">
                    {t('sources.heading')}
                </h2>
                <Button
                    size="sm"
                    variant="primary"
                    onClick={() => {
                        fileImport.clearRefusal();
                        setAddOpen(true);
                    }}
                >
                    {t('sources.import')}
                </Button>
            </div>
            <LoadError query={[list, counted]} />
            {/* A list that could not be read again is not empty. */}
            {list.isError && !list.data?.length ? null : (
                <SourcesTable
                    readOnly
                    className="min-h-60 flex-1"
                    loading={list.isPending}
                    groups={[]}
                    ungrouped={(list.data ?? []).map(source => {
                        const count = counts.get(source.id);
                        const row = {
                            id: source.id,
                            title: source.title,
                            format: t(`sources.format.${formatKey(source)}`),
                            target
                        };

                        return count === undefined
                            ? row
                            : {
                                  ...row,
                                  target: count.target,
                                  words: count.words,
                                  unknown: count.words - count.knownWords,
                                  coverage: count.percent,
                                  gapWords: count.gapWords
                              };
                    })}
                    empty={<NoSources />}
                    renderSourceLink={(sourceId, props) => (
                        <Link
                            to="/projects/$projectId/sources/$sourceId"
                            params={{ projectId, sourceId }}
                            {...props}
                        />
                    )}
                    onCollapseChange={none}
                    onMoveSource={none}
                    onMoveGroup={none}
                    onImportHere={none}
                    onDropFiles={none}
                    onRename={none}
                    onDelete={none}
                />
            )}
            <AddSourceDialog
                open={addOpen}
                onClose={() => {
                    setAddOpen(false);
                }}
                project={name}
                fileImport={fileImport}
                onPaste={source => create.mutateAsync({ projectId, ...source })}
            />
        </section>
    );
}

const formatKey = ({ fileName }: Source) => (fileName === undefined ? 'pasted' : 'txt');
