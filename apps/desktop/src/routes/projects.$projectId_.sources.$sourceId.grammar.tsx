import { createFileRoute, getRouteApi } from '@tanstack/react-router';

import { sourcesOf } from '@/fake/sources';

import { GrammarTab } from './-components/grammar-tab';

export const Route = createFileRoute('/projects/$projectId_/sources/$sourceId/grammar')({
    component: SourceGrammar
});

const sourceRoute = getRouteApi('/projects/$projectId_/sources/$sourceId');

/** The Grammar Patterns of one Source; the Scope is the Source, so there is no picker. */
function SourceGrammar() {
    const { project } = sourceRoute.useLoaderData();

    return <GrammarTab share={1 / Math.max(1, sourcesOf(project.id).length)} />;
}
