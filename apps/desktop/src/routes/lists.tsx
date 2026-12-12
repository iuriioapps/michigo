import { Outlet, createFileRoute } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { NameDialog } from '@/components/features/name-dialog';
import { PageHeader } from '@/components/patterns/page-header';
import { Button } from '@/components/ui/button';
import { useToastManager } from '@/components/ui/toast';
import { WordListNav } from '@/components/features/word-list-nav';
import { wordLists } from '@/fake/lists';
import { projects } from '@/fake/projects';

export const Route = createFileRoute('/lists')({ component: WordListsPage });

/** Every Word List, grouped by owner: Global first, then each Project. */
function WordListsPage() {
    const { t } = useTranslation();
    const toasts = useToastManager();
    const [newOpen, setNewOpen] = useState(false);
    const groups = [
        {
            id: 'global',
            heading: t('lists.global'),
            lists: wordLists.filter(list => list.projectId === undefined)
        },
        ...projects.map(project => ({
            id: project.id,
            heading: project.name,
            lists: wordLists.filter(list => list.projectId === project.id)
        }))
    ];

    return (
        <div className="flex h-full flex-col">
            <PageHeader
                title={t('lists.title')}
                description={t('lists.description')}
                actions={
                    <Button
                        variant="primary"
                        onClick={() => {
                            setNewOpen(true);
                        }}
                    >
                        <Plus />
                        {t('lists.new')}
                    </Button>
                }
            />
            <div className="flex min-h-0 flex-1 gap-8 px-8 pb-8">
                <WordListNav
                    groups={groups}
                    link={list => ({ to: '/lists/$listId', params: { listId: list.id } })}
                />
                <Outlet />
            </div>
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
