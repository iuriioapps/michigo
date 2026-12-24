import type { Source } from '@michigo/core/schemas';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link, getRouteApi } from '@tanstack/react-router';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { LoadError } from '@/components/features/load-error';
import { SourcesTable } from '@/components/patterns/sources-table';
import { Button } from '@/components/ui/button';
import { orpc } from '@/lib/rpc';

import { AddSourceDialog } from './add-source-dialog';
import { NoSources } from './no-sources';

const none = () => undefined;
const project = getRouteApi('/projects/$projectId');

/**
 * The Sources tab of a stored Project.
 * shortcut: Import only pastes, until files are read (#171), and the rows have no menu and no drag, until groups are stored (#175).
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

    return (
        <section aria-labelledby={headingId} className="flex min-h-0 flex-1 flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
                <h2 id={headingId} className="flex-1 text-sm font-medium whitespace-nowrap">
                    {t('sources.heading')}
                </h2>
                <Button
                    size="sm"
                    variant="primary"
                    onClick={() => {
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
                pasteOnly
                onPaste={source => create.mutateAsync({ projectId, ...source })}
            />
        </section>
    );
}

const formatKey = ({ fileName }: Source) => (fileName === undefined ? 'pasted' : 'txt');
