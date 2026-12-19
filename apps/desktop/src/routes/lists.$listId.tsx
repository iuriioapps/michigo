import { createFileRoute, notFound, useNavigate } from '@tanstack/react-router';

import { WordListView } from '@/components/features/word-list-view';
import { fakeList } from '@/fake/lists';
import { fakeProject, projects } from '@/fake/projects';
import { sourcesOf } from '@/fake/sources';
import { wordsIn } from '@/fake/words';

export const Route = createFileRoute('/lists/$listId')({
    loader: ({ params: { listId } }) => {
        const list = fakeList(listId);

        if (list === undefined) {
            throw notFound();
        }

        return list;
    },
    component: ListPage
});

// Every word with the number of Sources that hold it, as the global screen counts them.
const ids = projects.flatMap(project => sourcesOf(project.id).map(source => source.id));
const allRows = wordsIn(ids, ids);

function ListPage() {
    const list = Route.useLoaderData();
    const navigate = useNavigate();

    return (
        <WordListView
            list={list}
            rows={allRows.filter(row => list.wordIds.includes(row.id))}
            owner={list.projectId === undefined ? undefined : fakeProject(list.projectId)?.name}
            view="wordList"
            onDeleted={() => {
                void navigate({ to: '/lists', replace: true });
            }}
        />
    );
}
