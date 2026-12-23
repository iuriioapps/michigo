import {
    Link,
    Outlet,
    createFileRoute,
    notFound,
    useMatch,
    useNavigate
} from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { CoverageMeter } from '@/components/patterns/coverage-meter';
import { PageHeader } from '@/components/patterns/page-header';
import { buttonClasses } from '@/components/ui/button';
import { Tabs, tabClasses } from '@/components/ui/tabs';
import { emptyProject, fakeProject } from '@/fake/projects';
import { textLang } from '@/lib/lang';
import { orpc } from '@/lib/rpc';

export const Route = createFileRoute('/projects/$projectId')({
    // The loader decides whether the page exists, so the component never sees a missing Project.
    loader: async ({ context: { queryClient }, params: { projectId } }) => {
        const fixture = fakeProject(projectId);

        if (fixture !== undefined) {
            return fixture;
        }
        const projects = await queryClient.query({
            ...orpc.projects.list.queryOptions(),
            staleTime: 'static'
        });
        const project = projects.find(candidate => candidate.id === projectId);

        if (project === undefined) {
            throw notFound();
        }

        return emptyProject(project);
    },
    notFoundComponent: ProjectNotFound,
    component: ProjectLayout
});

const tabs = [
    { to: '/projects/$projectId/sources', label: 'sources' },
    { to: '/projects/$projectId/words', label: 'words' },
    { to: '/projects/$projectId/grammar', label: 'grammar' },
    { to: '/projects/$projectId/lists', label: 'lists' },
    { to: '/projects/$projectId/settings', label: 'settings' }
] as const;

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

/** The Project header and its tabs over the open tab, which fills the rest of the pane. */
function ProjectLayout() {
    const { t } = useTranslation();
    const project = Route.useLoaderData();
    const navigate = useNavigate();
    const onWords =
        useMatch({ from: '/projects/$projectId/words', shouldThrow: false }) !== undefined;
    const [coverageOpen, setCoverageOpen] = useState(false);

    return (
        <div className="flex h-full flex-col">
            <PageHeader
                title={project.name}
                titleLang={textLang(project.name)}
                breadcrumb={[
                    <Link key="projects" to="/">
                        {t('projects.title')}
                    </Link>
                ]}
                // A Project with no words has no Coverage to show.
                meter={
                    project.totalWords === 0 ? undefined : (
                        <CoverageMeter
                            open={coverageOpen}
                            onOpenChange={setCoverageOpen}
                            scope={{
                                kind: 'project',
                                sources: project.sourceCount,
                                average: project.counting === 'average'
                            }}
                            coverage={project.coverage}
                            knownWords={project.knownWords}
                            totalWords={project.totalWords}
                            target={project.target}
                            targetSetOn={project.targetSetOn}
                            wordsLeft={project.wordsLeft}
                            onShowGapWords={() => {
                                setCoverageOpen(false);
                                void navigate({
                                    to: '/projects/$projectId/words',
                                    params: { projectId: project.id },
                                    state: { known: 'gap', presetAt: Date.now() },
                                    // From the Words tab itself, so Back does not apply the preset again.
                                    replace: onWords
                                });
                            }}
                            onChangeTarget={() => {
                                setCoverageOpen(false);
                                void navigate({
                                    to: '/projects/$projectId/settings',
                                    params: { projectId: project.id }
                                });
                            }}
                        />
                    )
                }
            />
            <Tabs aria-label={t('project.tabs.label')} className="shrink-0 px-7">
                {tabs.map(({ label, ...tab }) => (
                    <Link
                        key={tab.to}
                        {...tab}
                        params={{ projectId: project.id }}
                        className={tabClasses}
                    >
                        {t(`project.tabs.${label}`)}
                    </Link>
                ))}
            </Tabs>
            {/* Keyed by the Project, so a tab's state starts over when another Project opens. The least height
                keeps a tab usable in a small or zoomed window, where the page then scrolls too. */}
            <div key={project.id} className="flex min-h-90 flex-1 flex-col px-8 pt-4 pb-8">
                <Outlet />
            </div>
        </div>
    );
}
