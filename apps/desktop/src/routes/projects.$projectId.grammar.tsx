import { createFileRoute, getRouteApi } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ScopePicker, type ScopeTree } from '@/components/patterns/scope-picker';
import { grammarPatterns } from '@/fake/grammar';
import { projectSources, sourcesOf } from '@/fake/sources';
import { textLang } from '@/lib/lang';

import { GrammarTab } from './-components/grammar-tab';

export const Route = createFileRoute('/projects/$projectId/grammar')({ component: ProjectGrammar });

const project = getRouteApi('/projects/$projectId');

// The patterns a share of the Project's Sources holds.
const patterns = (share: number) =>
    grammarPatterns.filter(pattern => Math.round(pattern.occurrences * share) > 0).length;

function ProjectGrammar() {
    const { t } = useTranslation();
    const { id: projectId } = project.useLoaderData();
    const [scope, setScope] = useState(projectId);
    const all = sourcesOf(projectId);
    const tree = projectSources[projectId] ?? { groups: [], ungrouped: [] };
    const source = (item: { id: string; title: string }) => ({
        id: item.id,
        title: item.title,
        lang: textLang(item.title),
        count: patterns(1 / Math.max(1, all.length))
    });
    const scopeTree: ScopeTree = {
        id: projectId,
        count: grammarPatterns.length,
        groups: tree.groups.map(group => ({
            id: group.id,
            name: group.name,
            lang: textLang(group.name),
            sources: group.sources.map(source)
        })),
        ungrouped: tree.ungrouped.map(source)
    };
    const inScope =
        scope === projectId
            ? all.length
            : (tree.groups.find(group => group.id === scope)?.sources.length ?? 1);

    return (
        <GrammarTab
            share={inScope / Math.max(1, all.length)}
            scope={
                <ScopePicker
                    scope={{ tree: scopeTree, value: scope }}
                    onScopeChange={setScope}
                    formatCount={count => t('grammar.patterns', { count })}
                />
            }
        />
    );
}
