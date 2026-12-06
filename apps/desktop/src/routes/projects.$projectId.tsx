import { useSuspenseQuery } from '@tanstack/react-query';
import { Link, createFileRoute, notFound } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { PageHeader } from '@/components/page-header';
import { buttonClasses } from '@/components/ui/button';
import { textLang } from '@/lib/lang';
import { orpc } from '@/lib/rpc';

// Derived from the list rather than fetched on its own. A `projects.get`
// procedure is worth adding once the page needs fields the list rows do not carry.
const projectsQuery = orpc.projects.list.queryOptions();

export const Route = createFileRoute('/projects/$projectId')({
    // The loader decides whether the page exists, so the component never sees a missing Project.
    loader: async ({ context: { queryClient }, params: { projectId } }) => {
        const projects = await queryClient.query({ ...projectsQuery, staleTime: 'static' });

        if (!projects.some(project => project.id === projectId)) {
            throw notFound();
        }
    },
    notFoundComponent: ProjectNotFound,
    component: ProjectPage
});

function ProjectNotFound() {
    const { t } = useTranslation();

    return (
        <PageHeader
            title={t('project.notFoundTitle')}
            description={t('project.notFoundDescription')}
        >
            <Link to="/" className={buttonClasses({ variant: 'outline' })}>
                <ArrowLeft />
                {t('project.allProjects')}
            </Link>
        </PageHeader>
    );
}

function ProjectPage() {
    const { t } = useTranslation();
    const { projectId } = Route.useParams();
    // The loader awaited the list, so this never suspends on first render.
    const { data: projects } = useSuspenseQuery(projectsQuery);
    const project = projects.find(candidate => candidate.id === projectId);

    // Removed after the page opened: the loader runs again on the next navigation.
    if (project === undefined) {
        return <ProjectNotFound />;
    }

    const created = Temporal.Instant.fromEpochMilliseconds(project.createdAt);

    return (
        <>
            <PageHeader
                title={project.name}
                titleLang={textLang(project.name)}
                description={t('project.description')}
            >
                <Link to="/" className={buttonClasses({ variant: 'outline' })}>
                    <ArrowLeft />
                    {t('project.allProjects')}
                </Link>
            </PageHeader>

            <div className="px-8 pb-8">
                <section className="surface flex max-w-2xl flex-col gap-2 p-4">
                    <h2 className="font-heading text-base font-medium">{t('project.details')}</h2>
                    <div className="flex items-baseline justify-between gap-4 text-sm">
                        <span className="text-muted-foreground">{t('project.created')}</span>
                        <time dateTime={created.toString()} className="font-mono">
                            {t('project.createdDateTime', { date: created })}
                        </time>
                    </div>
                    <div className="flex items-baseline justify-between gap-4 text-sm">
                        <span className="text-muted-foreground">{t('project.id')}</span>
                        <span className="font-mono text-xs">{project.id}</span>
                    </div>
                </section>
            </div>
        </>
    );
}
