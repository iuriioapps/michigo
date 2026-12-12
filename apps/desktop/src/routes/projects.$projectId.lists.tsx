import { Outlet, createFileRoute, getRouteApi } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { NameDialog } from '@/components/features/name-dialog';
import { Button } from '@/components/ui/button';
import { useToastManager } from '@/components/ui/toast';
import { WordListNav } from '@/components/features/word-list-nav';
import { wordLists } from '@/fake/lists';

export const Route = createFileRoute('/projects/$projectId/lists')({ component: ProjectLists });

const project = getRouteApi('/projects/$projectId');

/** The Project's own Word Lists: Names and Stopwords, then the lists the learner made. */
function ProjectLists() {
    const { t } = useTranslation();
    const toasts = useToastManager();
    const { id: projectId } = project.useLoaderData();
    const [newOpen, setNewOpen] = useState(false);
    const own = wordLists.filter(list => list.projectId === projectId);

    return (
        <div className="flex min-h-0 flex-1 gap-8">
            <div className="flex w-48 flex-none flex-col gap-3">
                <Button
                    size="sm"
                    variant="primary"
                    className="self-start"
                    onClick={() => {
                        setNewOpen(true);
                    }}
                >
                    <Plus />
                    {t('lists.newShort')}
                </Button>
                <WordListNav
                    groups={[
                        {
                            id: 'builtIn',
                            heading: t('lists.builtInGroup'),
                            lists: own.filter(list => list.kind !== 'custom')
                        },
                        {
                            id: 'own',
                            heading: t('lists.projectGroup'),
                            lists: own.filter(list => list.kind === 'custom')
                        }
                    ].filter(group => group.lists.length > 0)}
                    link={list => ({
                        to: '/projects/$projectId/lists/$listId',
                        params: { projectId, listId: list.id }
                    })}
                />
            </div>
            <Outlet />
            <NameDialog
                open={newOpen}
                onClose={() => {
                    setNewOpen(false);
                }}
                title={t('lists.new')}
                submitLabel={t('lists.create')}
                // shortcut: no list is made, until the Word List feature writes it to main.
                onSubmit={() => {
                    toasts.add({ title: t('lists.created'), type: 'success' });
                }}
            />
        </div>
    );
}
