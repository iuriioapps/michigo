import { createFileRoute, getRouteApi } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ScopePicker, type ScopeTree } from '@/components/patterns/scope-picker';
import { grammarPatterns } from '@/fake/grammar';
import { projectSources, sourcesOf } from '@/fake/sources';
import { textLang } from '@/lib/lang';

import { GrammarTab } from './-components/grammar-tab';
import { NothingToList } from './-components/no-sources';

export const Route = createFileRoute('/projects/$projectId/grammar')({ component: ProjectGrammar });

const project = getRouteApi('/projects/$projectId');

// A Source in the Scope picker, with every pattern: each counts at least once anywhere, as the
// Grammar tab counts it.
const source = (item: { id: string; title: string }) => ({
    id: item.id,
    title: item.title,
    lang: textLang(item.title),
    count: grammarPatterns.length
});

function ProjectGrammar() {
    const { t } = useTranslation();
    const { id: projectId } = project.useLoaderData();
    const [scope, setScope] = useState(projectId);
    const all = sourcesOf(projectId);
    const tree = projectSources[projectId] ?? { groups: [], ungrouped: [] };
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

    if (all.length === 0) {
        return (
            <div className="px-8 pt-4">
                <NothingToList />
            </div>
        );
    }

    return (
        <GrammarTab
            share={inScope / all.length}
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
