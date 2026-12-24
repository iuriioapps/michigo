import { createFileRoute, getRouteApi, useLocation } from '@tanstack/react-router';
import { useState } from 'react';

import type { ScopeTree } from '@/components/patterns/scope-picker';
import { WordView } from '@/components/features/word-view';
import { fakeProject } from '@/fake/projects';
import { projectSources, sourcesOf } from '@/fake/sources';
import { wordsIn } from '@/fake/words';
import { textLang } from '@/lib/lang';

import { NoSources } from './-components/no-sources';
import { useProjectCoverage } from './-components/project-coverage';
import { StoredWords } from './-components/stored-words';

export const Route = createFileRoute('/projects/$projectId/words')({ component: WordsTab });

const project = getRouteApi('/projects/$projectId');

function WordsTab() {
    const data = project.useLoaderData();
    const { project: counted } = useProjectCoverage(data);

    if (fakeProject(data.id) !== undefined) {
        return <SampleWords />;
    }

    // Undefined while the Coverage loads, or when it cannot. The page names that itself.
    return counted.sourceCount === 0 ? (
        <NoSources />
    ) : (
        <StoredWords projectId={data.id} name={data.name} />
    );
}

/** The sample Projects of the screenshots, which main does not know. */
function SampleWords() {
    const { id: projectId, target, wordsLeft } = project.useLoaderData();
    // Show Gap words in the coverage details opens the tab on that Known value.
    const location = useLocation();
    const preset =
        location.state.known === undefined
            ? undefined
            : { known: location.state.known, key: String(location.state.presetAt ?? 0) };
    const [scope, setScope] = useState(projectId);
    const sources = sourcesOf(projectId);
    const ids = sources.map(source => source.id);
    const tree = projectSources[projectId] ?? { groups: [], ungrouped: [] };
    const count = (scopeIds: readonly string[]) => wordsIn(ids, scopeIds).length;
    const scopeTree: ScopeTree = {
        id: projectId,
        count: count(ids),
        groups: tree.groups.map(group => ({
            id: group.id,
            name: group.name,
            lang: textLang(group.name),
            sources: group.sources.map(source => ({
                id: source.id,
                title: source.title,
                lang: textLang(source.title),
                count: count([source.id])
            }))
        })),
        ungrouped: tree.ungrouped.map(source => ({
            id: source.id,
            title: source.title,
            lang: textLang(source.title),
            count: count([source.id])
        }))
    };
    const scopeIds =
        scope === projectId
            ? ids
            : (tree.groups.find(group => group.id === scope)?.sources.map(source => source.id) ?? [
                  scope
              ]);

    if (sources.length === 0) {
        return (
            <div className="px-8 pt-4">
                <NoSources />
            </div>
        );
    }

    return (
        <WordView
            view="project"
            rows={wordsIn(ids, scopeIds)}
            scope={{ tree: scopeTree, value: scope }}
            onScopeChange={setScope}
            defaultKnown="unknown"
            preset={preset}
            targetReached={wordsLeft === 0}
            defaultSort={{ id: 'occurrences', desc: true }}
            target={target}
            properties={['partOfSpeech', 'wordList', 'names', 'kind', 'jlpt', 'frequency']}
            actions={[
                'markKnown',
                'addToWordList',
                'addToNames',
                'addToStopwords',
                'addToCardQueue',
                'delete'
            ]}
        />
    );
}
