import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { Plus, X } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useNewProject } from '@/components/features/new-project-dialog';
import { PageHeader } from '@/components/patterns/page-header';
import { Button } from '@/components/ui/button';
import { cardClasses } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { emptyProject, fakeProject } from '@/fake/projects';
import { errorCode } from '@/lib/error-code';
import { orpc } from '@/lib/rpc';
import { cn } from '@/lib/utils';

import { ProjectCard } from './-components/project-card';

export const Route = createFileRoute('/')({ component: ProjectsPage });

const steps = ['project', 'anki', 'known'] as const;

/** Three first steps on a first open, until the learner dismisses them. */
function GetStarted({ onDismiss }: { onDismiss: () => void }) {
    const { t } = useTranslation();
    const headingId = useId();

    return (
        <section className={cn(cardClasses(), 'flex flex-col gap-4')} aria-labelledby={headingId}>
            <div className="flex items-center justify-between gap-4">
                <h2 id={headingId}>{t('projects.getStarted.title')}</h2>
                <Button
                    variant="ghost"
                    icon={28}
                    aria-label={t('projects.getStarted.dismiss')}
                    onClick={onDismiss}
                >
                    <X />
                </Button>
            </div>
            <ol className="grid grid-cols-[repeat(auto-fit,minmax(13rem,1fr))] gap-6">
                {steps.map((step, index) => (
                    <li key={step} className="flex flex-col gap-1.5">
                        <div className="flex items-center gap-2">
                            <span
                                aria-hidden
                                className="grid size-5.5 shrink-0 place-items-center rounded-full bg-accent text-xs/4 font-semibold text-accent"
                            >
                                {t('projects.getStarted.number', { value: index + 1 })}
                            </span>
                            <h3>{t(`projects.getStarted.${step}.title`)}</h3>
                        </div>
                        <p className="text-sm text-muted">
                            {t(`projects.getStarted.${step}.description`)}
                        </p>
                    </li>
                ))}
            </ol>
        </section>
    );
}

function ProjectsPage() {
    const { t } = useTranslation();
    const openNewProject = useNewProject();
    // shortcut: dismissed for this window only, until settings persist it.
    const [showGetStarted, setShowGetStarted] = useState(true);
    const list = useQuery(orpc.projects.list.queryOptions());
    const projects = list.data?.map(project => fakeProject(project.id) ?? emptyProject(project));
    const sources = (projects ?? []).reduce((sum, project) => sum + project.sourceCount, 0);
    const newProject = (
        <Button variant="primary" onClick={openNewProject}>
            <Plus />
            {t('projects.newProject')}
        </Button>
    );

    return (
        <>
            <PageHeader
                title={t('projects.title')}
                description={
                    projects === undefined
                        ? undefined
                        : projects.length === 0
                          ? t('projects.none')
                          : t('projects.summary', {
                                projects: t('projects.count', { count: projects.length }),
                                sources: t('projects.sources', { count: sources })
                            })
                }
                actions={newProject}
            />

            <div className="flex flex-col gap-6 px-8 pb-8">
                {list.isError ? (
                    <div role="alert" className="flex items-center gap-4">
                        <p className="text-sm text-danger">
                            {t('errors.inline', { code: errorCode(list.error) })}
                        </p>
                        <Button
                            aria-disabled={list.isFetching || undefined}
                            aria-busy={list.isFetching || undefined}
                            onClick={() => {
                                if (!list.isFetching) {
                                    void list.refetch();
                                }
                            }}
                        >
                            {t('routes.tryAgain')}
                        </Button>
                    </div>
                ) : null}
                {projects === undefined ? (
                    list.isError ? null : (
                        <p className="text-sm text-muted">{t('common.loading')}</p>
                    )
                ) : projects.length === 0 ? (
                    <>
                        {showGetStarted ? (
                            <GetStarted
                                onDismiss={() => {
                                    setShowGetStarted(false);
                                }}
                            />
                        ) : null}
                        <EmptyState
                            heading={t('projects.none')}
                            headingLevel={2}
                            description={t('projects.getStarted.project.description')}
                            action={newProject}
                        />
                    </>
                ) : (
                    <ul
                        aria-label={t('projects.title')}
                        className="grid grid-cols-[repeat(auto-fill,minmax(17.5rem,1fr))] gap-4"
                    >
                        {projects.map(project => (
                            <li key={project.id} className="grid">
                                <ProjectCard project={project} />
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </>
    );
}
