import { createFileRoute, getRouteApi, redirect } from '@tanstack/react-router';

import { fakeProject } from '@/fake/projects';
import { sourcesOf } from '@/fake/sources';

import { GrammarTab } from './-components/grammar-tab';

export const Route = createFileRoute('/projects/$projectId_/sources/$sourceId/grammar')({
    // A stored Source has no such tab yet, but an address can name one.
    beforeLoad: ({ params }) => {
        if (fakeProject(params.projectId) === undefined) {
            throw redirect({ to: '/projects/$projectId/sources/$sourceId/reader', params });
        }
    },
    component: SourceGrammar
});

const sourceRoute = getRouteApi('/projects/$projectId_/sources/$sourceId');

/** The Grammar Patterns of one Source; the Scope is the Source, so there is no picker. */
function SourceGrammar() {
    const { project } = sourceRoute.useLoaderData().sample!;

    return <GrammarTab share={1 / Math.max(1, sourcesOf(project.id).length)} />;
}
