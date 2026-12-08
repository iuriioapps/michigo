import { Link, createFileRoute, notFound } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { PageHeader } from '@/components/patterns/page-header';
import { fakeProject } from '@/fake/projects';
import { fakeSource } from '@/fake/sources';
import { textLang } from '@/lib/lang';

// Outside the Project layout: a Source has its own header and tabs.
export const Route = createFileRoute('/projects/$projectId_/sources/$sourceId')({
    loader: ({ params: { projectId, sourceId } }) => {
        const project = fakeProject(projectId);
        const found = fakeSource(projectId, sourceId);

        if (project === undefined || found === undefined) {
            throw notFound();
        }

        return { project, ...found };
    },
    component: SourcePage
});

function SourcePage() {
    const { t } = useTranslation();
    const { project, source, group } = Route.useLoaderData();

    return (
        <PageHeader
            title={source.title}
            titleLang={textLang(source.title)}
            meta={t(`sources.format.${source.format}`)}
            density="reader"
            breadcrumb={[
                <Link key="projects" to="/">
                    {t('projects.title')}
                </Link>,
                <Link
                    key="project"
                    to="/projects/$projectId/sources"
                    params={{ projectId: project.id }}
                    lang={textLang(project.name)}
                >
                    {project.name}
                </Link>,
                <span key="group" lang={group === undefined ? undefined : textLang(group.name)}>
                    {group?.name ?? t('patterns.sourcesTable.ungrouped')}
                </span>
            ]}
        />
    );
}
