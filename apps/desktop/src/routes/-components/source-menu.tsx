import type { Source } from '@michigo/core/schemas';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useRouter } from '@tanstack/react-router';
import { Ellipsis } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import * as Menu from '@/components/ui/menu';
import { useToastManager } from '@/components/ui/toast';
import { errorCode } from '@/lib/error-code';
import { textLang } from '@/lib/lang';
import { orpc } from '@/lib/rpc';

import { DeleteSourceDialog, RenameSourceDialog } from './source-dialogs';
import { useArrange } from './use-arrange';
import { useWordExport } from './use-word-export';

const listOf = (projectId: string) => orpc.sources.list.queryKey({ input: { projectId } });

/** The Source menu on the page of a stored Source, with its dialogs. */
export function SourceMenu({ source }: { source: Source }) {
    const { t } = useTranslation();
    const toasts = useToastManager();
    const navigate = useNavigate();
    const router = useRouter();
    const queryClient = useQueryClient();
    const [dialog, setDialog] = useState<'rename' | 'delete'>();
    const { id, projectId } = source;
    const groups = useQuery(orpc.groups.list.queryOptions({ input: { projectId } })).data ?? [];
    const projects = useQuery(orpc.projects.list.queryOptions()).data ?? [];
    const others = projects.filter(project => project.id !== projectId);
    const { moveSource } = useArrange(projectId);
    const { isExporting, exportWords } = useWordExport();
    const moveToProject = useMutation(
        orpc.sources.moveToProject.mutationOptions({
            // Before the refresh: this address has no Source now.
            onSuccess: async (_, target) => {
                await queryClient.invalidateQueries({ queryKey: listOf(target.projectId) });
                // The learner can go to another page in the meantime, and stays there.
                if (router.state.location.pathname.includes(`/sources/${id}`)) {
                    await navigate({
                        to: '/projects/$projectId/sources/$sourceId/reader',
                        params: { projectId: target.projectId, sourceId: id },
                        replace: true
                    });
                }
                toasts.add({ title: t('source.moved'), type: 'success' });
            },
            onError: error => {
                toasts.add({
                    title: t('errors.inline', { code: errorCode(error) }),
                    type: 'error'
                });
            }
        })
    );
    const moving = moveToProject.isPending;
    const closeDialog = () => {
        setDialog(undefined);
    };

    return (
        <>
            <Menu.Root>
                <Menu.Trigger
                    render={
                        <Button
                            icon={32}
                            aria-label={t('source.menu.label')}
                            aria-busy={moving || isExporting || undefined}
                        />
                    }
                >
                    <Ellipsis aria-hidden />
                </Menu.Trigger>
                <Menu.Popup align="end" aria-label={t('source.menu.label')}>
                    <Menu.Item
                        onClick={() => {
                            setDialog('rename');
                        }}
                    >
                        {t('source.menu.rename')}
                    </Menu.Item>
                    {groups.length === 0 ? null : (
                        <Menu.SubmenuRoot>
                            <Menu.SubmenuTrigger>
                                {t('source.menu.moveToGroup')}
                            </Menu.SubmenuTrigger>
                            <Menu.Popup side="left" aria-label={t('source.menu.moveToGroup')}>
                                {[...groups, undefined].map(group => (
                                    <Menu.Item
                                        key={group?.id ?? ''}
                                        disabled={moving || group?.id === source.groupId}
                                        onClick={() => {
                                            moveSource(
                                                {
                                                    id,
                                                    groupId: group?.id ?? null,
                                                    // The end.
                                                    index: Number.MAX_SAFE_INTEGER
                                                },
                                                {
                                                    onSuccess: () => {
                                                        toasts.add({
                                                            title: t('source.moved'),
                                                            type: 'success'
                                                        });
                                                    }
                                                }
                                            );
                                        }}
                                    >
                                        {group === undefined ? (
                                            t('patterns.sourcesTable.ungrouped')
                                        ) : (
                                            <span lang={textLang(group.name)}>{group.name}</span>
                                        )}
                                    </Menu.Item>
                                ))}
                            </Menu.Popup>
                        </Menu.SubmenuRoot>
                    )}
                    {others.length === 0 ? null : (
                        <Menu.SubmenuRoot>
                            <Menu.SubmenuTrigger>
                                {t('source.menu.moveToProject')}
                            </Menu.SubmenuTrigger>
                            <Menu.Popup side="left" aria-label={t('source.menu.moveToProject')}>
                                {others.map(project => (
                                    <Menu.Item
                                        key={project.id}
                                        disabled={moving}
                                        onClick={() => {
                                            moveToProject.mutate({ id, projectId: project.id });
                                        }}
                                    >
                                        <span lang={textLang(project.name)}>{project.name}</span>
                                    </Menu.Item>
                                ))}
                            </Menu.Popup>
                        </Menu.SubmenuRoot>
                    )}
                    <Menu.Item
                        disabled={isExporting}
                        onClick={() => {
                            // All of them. The Words tab exports what it shows.
                            exportWords({
                                scope: { kind: 'source', id },
                                known: 'all',
                                sort: { by: 'occurrences', desc: true },
                                name: source.title
                            });
                        }}
                    >
                        {t('source.menu.export')}
                    </Menu.Item>
                    <Menu.Separator />
                    <Menu.Item
                        variant="danger"
                        disabled={moving}
                        onClick={() => {
                            setDialog('delete');
                        }}
                    >
                        {t('source.menu.delete')}
                    </Menu.Item>
                </Menu.Popup>
            </Menu.Root>
            <RenameSourceDialog open={dialog === 'rename'} onClose={closeDialog} source={source} />
            <DeleteSourceDialog
                open={dialog === 'delete'}
                onClose={closeDialog}
                source={source}
                onDeleted={async () => {
                    // Now, and not with the refresh that follows: that one can fail and leave it listed.
                    queryClient.setQueryData(listOf(projectId), list =>
                        list?.filter(item => item.id !== id)
                    );
                    await navigate({
                        to: '/projects/$projectId/sources',
                        params: { projectId },
                        replace: true
                    });
                    // The button that opened the dialog went with the page.
                    document.querySelector<HTMLElement>('main section button')?.focus();
                }}
            />
        </>
    );
}
