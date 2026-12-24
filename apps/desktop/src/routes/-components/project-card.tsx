import { Link } from '@tanstack/react-router';
import { Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import type { FakeProject } from '@/fake/projects';
import { cardClasses } from '@/components/ui/card';
import { CoverageBar } from '@/components/ui/coverage-bar';
import { Meta } from '@/components/ui/meta';
import { textLang } from '@/lib/lang';
import { cn } from '@/lib/utils';

/** One Project on the Projects grid: its Coverage against the target once it has words. The whole card is the link. */
export function ProjectCard({ project }: { project: FakeProject }) {
    const { t } = useTranslation();

    return (
        <Link
            to="/projects/$projectId"
            params={{ projectId: project.id }}
            className={cn(cardClasses({ padding: 'large' }), 'flex flex-col gap-4')}
        >
            <div className="flex items-start justify-between gap-3">
                <h2
                    lang={textLang(project.name)}
                    className="min-w-0 text-lg/[1.3] font-semibold [overflow-wrap:anywhere]"
                >
                    {project.name}
                </h2>
                {project.sourceCount === undefined ? null : (
                    <Meta>{t('projects.sources', { count: project.sourceCount })}</Meta>
                )}
            </div>
            {project.totalWords === 0 ? null : <CardCoverage project={project} />}
        </Link>
    );
}

function CardCoverage({ project }: { project: FakeProject }) {
    const { t } = useTranslation();
    const unknown = project.totalWords - project.knownWords;
    const reached = project.coverage >= project.target;

    return (
        <>
            <div className="flex flex-col gap-1">
                <span className="text-4xl/none font-semibold tracking-[-0.02em] text-heading tabular-nums">
                    {t('projects.card.percent', { value: project.coverage })}
                </span>
                <span className="text-sm text-muted">{t('projects.card.coverage')}</span>
            </div>
            <CoverageBar
                size={6}
                value={project.coverage}
                target={project.target}
                aria-label={t('projects.card.coverageOf', { name: project.name })}
            />
            <div className="flex flex-col gap-0.5 text-sm">
                <span>
                    {project.unrecognized
                        ? t('projects.card.wordsUnrecognized', {
                              count: project.totalWords,
                              unknown,
                              unrecognized: project.unrecognized
                          })
                        : t('projects.card.words', { count: project.totalWords, unknown })}
                </span>
                {reached ? (
                    <Meta>
                        <Check aria-hidden />
                        {t('projects.card.reached', { target: project.target })}
                    </Meta>
                ) : (
                    <span className="text-muted">
                        {t('projects.card.wordsLeft', {
                            count: project.wordsLeft,
                            target: project.target
                        })}
                    </span>
                )}
            </div>
        </>
    );
}
