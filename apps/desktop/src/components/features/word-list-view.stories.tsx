import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fn } from 'storybook/test';

import preview from '../../../.storybook/preview';
import { Toaster } from '@/components/ui/toast';
import { fakeList, type FakeList } from '@/fake/lists';
import { projects } from '@/fake/projects';
import { sourcesOf } from '@/fake/sources';
import { wordsIn } from '@/fake/words';

import { WordListView } from './word-list-view';

const ids = projects.flatMap(project => sourcesOf(project.id).map(source => source.id));
const allRows = wordsIn(ids, ids);
const list = (id: string): FakeList => {
    const found = fakeList(id);

    if (found === undefined) {
        throw new Error(`No fixture list ${id}`);
    }

    return found;
};
const rowsOf = (id: string) => allRows.filter(row => list(id).wordIds.includes(row.id));

const queryClient = new QueryClient();

// Too wide for light and dark side by side, so each story takes one theme.
const meta = preview.meta({
    component: WordListView,
    decorators: [
        Story => (
            <QueryClientProvider client={queryClient}>
                <Toaster>{Story()}</Toaster>
            </QueryClientProvider>
        ),
        Story => <div className="flex h-90 flex-col">{Story()}</div>
    ],
    args: { list: list('cooking'), rows: rowsOf('cooking'), view: 'wordList', onDeleted: fn() }
});

export const Custom = meta.story({ parameters: { themes: 'light' } });

export const BuiltIn = meta.story({
    parameters: { themes: 'dark' },
    args: { list: list('global-stopwords'), rows: rowsOf('global-stopwords') }
});

/** A Project's own list, in its Lists tab: the owner shows beside the name. */
export const ProjectList = meta.story({
    parameters: { themes: 'light' },
    args: {
        list: list('magic'),
        rows: rowsOf('magic'),
        view: 'projectList',
        owner: '星降る森の旅人'
    }
});
