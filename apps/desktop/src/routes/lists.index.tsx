import { createFileRoute, redirect } from '@tanstack/react-router';

// Word Lists opens on the global Names list, the first in the list.
export const Route = createFileRoute('/lists/')({
    beforeLoad: () => {
        throw redirect({ to: '/lists/$listId', params: { listId: 'global-names' }, replace: true });
    }
});
