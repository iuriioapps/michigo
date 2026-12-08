import { Link, createFileRoute, notFound } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { PageHeader } from '@/components/patterns/page-header';
import { buttonClasses } from '@/components/ui/button';
import { fakeProject } from '@/fake/projects';
import { textLang } from '@/lib/lang';

export const Route = createFileRoute('/projects/$projectId')({
    // The loader decides whether the page exists, so the component never sees a missing Project.
    loader: ({ params: { projectId } }) => {
        const project = fakeProject(projectId);

        if (project === undefined) {
            throw notFound();
        }

        return project;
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
            actions={
                <Link to="/" className={buttonClasses()}>
                    <ArrowLeft />
                    {t('project.allProjects')}
                </Link>
            }
        />
    );
}

function ProjectPage() {
    const { t } = useTranslation();
    const project = Route.useLoaderData();

    return (
        <PageHeader
            title={project.name}
            titleLang={textLang(project.name)}
            breadcrumb={[
                <Link key="projects" to="/">
                    {t('projects.title')}
                </Link>
            ]}
        />
    );
}
