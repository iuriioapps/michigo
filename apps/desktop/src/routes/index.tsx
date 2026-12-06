import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useNewProject } from '@/components/new-project-dialog';
import { PageHeader } from '@/components/patterns/page-header';
import { Button } from '@/components/ui/button';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { errorCode } from '@/lib/error-code';
import { orpc } from '@/lib/rpc';

import { ProjectCard } from './-components/project-card';

export const Route = createFileRoute('/')({ component: ProjectsPage });

type Sort = 'group' | 'easiest';

function ProjectsPage() {
    const { t } = useTranslation();
    const projects = useQuery(orpc.projects.list.queryOptions());
    const openNewProject = useNewProject();
    // Nothing reads this yet — the card design and its ordering are a separate
    // effort. It is here so the control is wired rather than decorative.
    const [sort, setSort] = useState<Sort>('group');

    return (
        <>
            <PageHeader
                title={t('projects.title')}
                description={t('projects.description')}
                actions={
                    <>
                        <SegmentedControl
                            aria-label={t('projects.sortLabel')}
                            value={sort}
                            onChange={setSort}
                            options={[
                                { value: 'group', label: t('projects.sortByGroup') },
                                { value: 'easiest', label: t('projects.sortEasiest') }
                            ]}
                        />
                        <Button variant="primary" onClick={openNewProject}>
                            <Plus />
                            {t('projects.newProject')}
                        </Button>
                    </>
                }
            />

            <div className="px-8 pb-8">
                {projects.isError ? (
                    <p className="text-sm text-danger">
                        {t('errors.inline', { code: errorCode(projects.error) })}
                    </p>
                ) : null}

                {projects.data?.length === 0 ? (
                    <p className="text-sm text-muted">{t('projects.empty')}</p>
                ) : (
                    <div className="grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-4">
                        {projects.data?.map(project => (
                            <ProjectCard key={project.id} project={project} />
                        ))}
                    </div>
                )}
            </div>
        </>
    );
}
