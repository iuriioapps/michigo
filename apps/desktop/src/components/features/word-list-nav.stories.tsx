import preview from '../../../.storybook/preview';
import { withRouter } from '../../../.storybook/router';
import { wordLists } from '@/fake/lists';

import { WordListNav } from './word-list-nav';

// The preview draws every story in light and dark, so each landmark appears twice.
const parameters = {
    a11y: { config: { rules: [{ id: 'landmark-unique', enabled: false }] } }
};

const meta = preview.meta({
    parameters,
    component: WordListNav,
    decorators: [withRouter],
    args: {
        groups: [
            {
                id: 'global',
                heading: 'Global',
                lists: wordLists.filter(list => list.projectId === undefined)
            },
            {
                id: 'hoshi',
                heading: '星降る森の旅人',
                lists: wordLists.filter(list => list.projectId === 'hoshi')
            }
        ],
        link: list => ({ to: '/lists/$listId', params: { listId: list.id } })
    }
});

export const Groups = meta.story({});
