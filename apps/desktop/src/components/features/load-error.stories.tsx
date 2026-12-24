import preview from '../../../.storybook/preview';
import { LoadError } from './load-error';

const meta = preview.meta({
    title: 'Features/Load error',
    component: LoadError,
    args: {
        query: {
            isError: true,
            error: new Error('storage.failed'),
            isFetching: false,
            refetch: () => Promise.reject(new Error('A story reads nothing'))
        }
    }
});

export const Failed = meta.story({});
