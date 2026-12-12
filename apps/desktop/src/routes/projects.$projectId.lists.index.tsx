import { createFileRoute, redirect } from '@tanstack/react-router';

// The Lists tab opens on the Project's Names.
export const Route = createFileRoute('/projects/$projectId/lists/')({
    beforeLoad: ({ params }) => {
        throw redirect({
            to: '/projects/$projectId/lists/$listId',
            params: { ...params, listId: `${params.projectId}-names` },
            replace: true
        });
    }
});
