import { createFileRoute, getRouteApi, useLocation } from '@tanstack/react-router';

import { WordView } from '@/components/features/word-view';
import { sourcesOf } from '@/fake/sources';
import { wordsIn } from '@/fake/words';

import { StoredWords } from './-components/stored-words';

export const Route = createFileRoute('/projects/$projectId_/sources/$sourceId/words')({
    component: SourceWordsTab
});

const sourceRoute = getRouteApi('/projects/$projectId_/sources/$sourceId');

/** The Project's word view with its Scope fixed to this Source. */
function SourceWordsTab() {
    const { stored, sample } = sourceRoute.useLoaderData();

    return stored === undefined ? (
        <SampleWords {...sample} />
    ) : (
        <div className="flex min-h-0 flex-1 flex-col px-8 pt-4 pb-8">
            <StoredWords
                projectId={stored.project.id}
                sourceId={stored.text.source.id}
                name={stored.text.source.title}
            />
        </div>
    );
}

function SampleWords({
    project,
    source
}: Pick<
    NonNullable<ReturnType<typeof sourceRoute.useLoaderData>['sample']>,
    'project' | 'source'
>) {
    const location = useLocation();
    const preset =
        location.state.known === undefined
            ? undefined
            : { known: location.state.known, key: String(location.state.presetAt ?? 0) };

    return (
        <div className="flex min-h-0 flex-1 flex-col px-8 pt-4 pb-8">
            <WordView
                view="source"
                rows={wordsIn(
                    sourcesOf(project.id).map(item => item.id),
                    [source.id]
                )}
                scope="source"
                defaultKnown="unknown"
                preset={preset}
                targetReached={source.gapWords === 0}
                defaultSort={{ id: 'occurrences', desc: true }}
                target={project.target}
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
        </div>
    );
}
