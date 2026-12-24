import { useQueries, useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { Plus, X } from 'lucide-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { LoadError } from '@/components/features/load-error';
import { useNewProject } from '@/components/features/new-project-dialog';
import { PageHeader } from '@/components/patterns/page-header';
import { Button } from '@/components/ui/button';
import { cardClasses } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { emptyProject, fakeProject, withCoverage } from '@/fake/projects';
import { orpc } from '@/lib/rpc';
import { cn } from '@/lib/utils';

import { ProjectCard } from './-components/project-card';
import { projectCoverage } from './-components/project-coverage';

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
    const counts = useQueries({
        queries: (list.data ?? []).map(({ id }) => projectCoverage(id))
    });
    const projects = list.data?.map(
        (project, at) =>
            fakeProject(project.id) ?? withCoverage(emptyProject(project), counts[at]?.data)
    );
    // Missing until every Project is counted.
    const sources = projects?.reduce<number | undefined>(
        (sum, { sourceCount }) =>
            sum === undefined || sourceCount === undefined ? undefined : sum + sourceCount,
        0
    );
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
                          : sources === undefined
                            ? t('projects.count', { count: projects.length })
                            : t('projects.summary', {
                                  projects: t('projects.count', { count: projects.length }),
                                  sources: t('projects.sources', { count: sources })
                              })
                }
                actions={newProject}
            />

            <div className="flex flex-col gap-6 px-8 pb-8">
                <LoadError query={[list, ...counts]} />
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
