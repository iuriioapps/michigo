import { Link, Outlet, createFileRoute, notFound, useNavigate } from '@tanstack/react-router';
import { Ellipsis } from 'lucide-react';
import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { NameDialog } from '@/components/features/name-dialog';
import { CoverageMeter } from '@/components/patterns/coverage-meter';
import { PageHeader } from '@/components/patterns/page-header';
import { ReadingOptions } from '@/components/patterns/reading-options';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import * as Menu from '@/components/ui/menu';
import { Tabs, tabClasses } from '@/components/ui/tabs';
import { useToastManager } from '@/components/ui/toast';
import { fakeProject, projects } from '@/fake/projects';
import { fakeSource, projectSources } from '@/fake/sources';
import { textLang } from '@/lib/lang';
import { readingDefaults, useReadingOptions } from '@/lib/reading-options';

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
    component: SourceLayout
});

const tabs = [
    { to: '/projects/$projectId/sources/$sourceId/reader', label: 'reader' },
    { to: '/projects/$projectId/sources/$sourceId/words', label: 'words' },
    { to: '/projects/$projectId/sources/$sourceId/grammar', label: 'grammar' }
] as const;

/** The Source header, with its coverage, Reading options and Source menu, over its tabs. */
function SourceLayout() {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const toasts = useToastManager();
    const { project, source, group } = Route.useLoaderData();
    const [coverageOpen, setCoverageOpen] = useState(false);
    const [options, setOptions] = useReadingOptions();
    const [dialog, setDialog] = useState<'rename' | 'delete'>();
    const params = { projectId: project.id, sourceId: source.id };
    const groups = projectSources[project.id]?.groups ?? [];
    // shortcut: the menu's moves and export only confirm, until the Source feature does them.
    const done = (title: string) => {
        toasts.add({ title, type: 'success' });
    };

    return (
        <div className="flex h-full flex-col">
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
                meter={
                    <CoverageMeter
                        open={coverageOpen}
                        onOpenChange={setCoverageOpen}
                        scope={{ kind: 'source' }}
                        coverage={source.coverage}
                        knownWords={source.words - source.unknown}
                        totalWords={source.words}
                        target={project.target}
                        targetSetOn="project"
                        wordsLeft={source.gapWords}
                        onShowGapWords={() => {
                            setCoverageOpen(false);
                            void navigate({
                                to: '/projects/$projectId/sources/$sourceId/words',
                                params,
                                state: { known: 'gap', presetAt: Date.now() }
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
                }
                readingOptions={
                    <ReadingOptions
                        values={options}
                        defaults={readingDefaults}
                        jlptListActive
                        onChange={setOptions}
                        onReset={() => {
                            setOptions(readingDefaults);
                        }}
                    />
                }
                sourceMenu={
                    <Menu.Root>
                        <Menu.Trigger
                            render={<Button icon={32} aria-label={t('source.menu.label')} />}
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
                            <Menu.SubmenuRoot>
                                <Menu.SubmenuTrigger>
                                    {t('source.menu.moveToGroup')}
                                </Menu.SubmenuTrigger>
                                <Menu.Popup side="left" aria-label={t('source.menu.moveToGroup')}>
                                    {[...groups, undefined].map(target => (
                                        <Menu.Item
                                            key={target?.id ?? ''}
                                            disabled={target?.id === group?.id}
                                            onClick={() => {
                                                done(t('source.moved'));
                                            }}
                                        >
                                            {target === undefined ? (
                                                t('patterns.sourcesTable.ungrouped')
                                            ) : (
                                                <span lang={textLang(target.name)}>
                                                    {target.name}
                                                </span>
                                            )}
                                        </Menu.Item>
                                    ))}
                                </Menu.Popup>
                            </Menu.SubmenuRoot>
                            <Menu.SubmenuRoot>
                                <Menu.SubmenuTrigger>
                                    {t('source.menu.moveToProject')}
                                </Menu.SubmenuTrigger>
                                <Menu.Popup side="left" aria-label={t('source.menu.moveToProject')}>
                                    {projects
                                        .filter(other => other.id !== project.id)
                                        .map(other => (
                                            <Menu.Item
                                                key={other.id}
                                                onClick={() => {
                                                    done(t('source.moved'));
                                                }}
                                            >
                                                <span lang={textLang(other.name)}>
                                                    {other.name}
                                                </span>
                                            </Menu.Item>
                                        ))}
                                </Menu.Popup>
                            </Menu.SubmenuRoot>
                            <Menu.Item
                                onClick={() => {
                                    done(t('source.exported'));
                                }}
                            >
                                {t('source.menu.export')}
                            </Menu.Item>
                            <Menu.Separator />
                            <Menu.Item
                                variant="danger"
                                onClick={() => {
                                    setDialog('delete');
                                }}
                            >
                                {t('source.menu.delete')}
                            </Menu.Item>
                        </Menu.Popup>
                    </Menu.Root>
                }
            />
            <Tabs aria-label={t('source.tabs.label')} className="shrink-0 px-7">
                {tabs.map(({ label, ...tab }) => (
                    <Link key={tab.to} {...tab} params={params} className={tabClasses}>
                        {t(`source.tabs.${label}`)}
                    </Link>
                ))}
            </Tabs>
            {/* Keyed by the Source, so a tab's state starts over when another Source opens. The least height
                keeps a tab usable in a small or zoomed window, where the page then scrolls too. */}
            <div key={source.id} className="flex min-h-90 flex-1 flex-col">
                <Outlet />
            </div>

            <NameDialog
                open={dialog === 'rename'}
                onClose={() => {
                    setDialog(undefined);
                }}
                title={t('sources.renameSource')}
                initialName={source.title}
                submitLabel={t('sources.save')}
                onSubmit={() => {
                    done(t('source.renamed'));
                }}
            />
            <ConfirmDialog
                open={dialog === 'delete'}
                onClose={() => {
                    setDialog(undefined);
                }}
                tone="danger"
                title={
                    <Trans
                        i18nKey="sources.deleteSource.title"
                        values={{ name: source.title }}
                        components={{ name: <span lang={textLang(source.title)} /> }}
                    />
                }
                confirmLabel={t('sources.deleteSource.confirm')}
                cancelLabel={t('sources.cancel')}
                // shortcut: nothing is deleted, until the Source feature deletes it in main.
                onConfirm={() => {
                    setDialog(undefined);
                    void navigate({
                        to: '/projects/$projectId/sources',
                        params: { projectId: project.id }
                    });
                }}
            >
                <p>{t('sources.deleteSource.body')}</p>
            </ConfirmDialog>
        </div>
    );
}
