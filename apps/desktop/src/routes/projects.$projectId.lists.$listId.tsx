import { createFileRoute, notFound, useNavigate } from '@tanstack/react-router';

import { WordListView } from '@/components/word-list-view';
import { fakeList } from '@/fake/lists';
import { sourcesOf } from '@/fake/sources';
import { wordsIn } from '@/fake/words';

export const Route = createFileRoute('/projects/$projectId/lists/$listId')({
    loader: ({ params: { projectId, listId } }) => {
        const list = fakeList(listId);

        if (list?.projectId !== projectId) {
            throw notFound();
        }

        return list;
    },
    component: ProjectList
});

/** A Project's list, with each word's Occurrences in the Project. */
function ProjectList() {
    const list = Route.useLoaderData();
    const { projectId } = Route.useParams();
    const navigate = useNavigate();
    const ids = sourcesOf(projectId).map(source => source.id);

    return (
        <WordListView
            list={list}
            rows={wordsIn(ids, ids).filter(row => list.wordIds.includes(row.id))}
            view="projectList"
            onDeleted={() => {
                void navigate({
                    to: '/projects/$projectId/lists',
                    params: { projectId },
                    replace: true
                });
            }}
        />
    );
}
