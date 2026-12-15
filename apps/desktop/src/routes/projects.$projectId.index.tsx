import { createFileRoute, redirect } from '@tanstack/react-router';

// A Project opens on its Sources tab.
export const Route = createFileRoute('/projects/$projectId/')({
    beforeLoad: ({ params }) => {
        throw redirect({ to: '/projects/$projectId/sources', params, replace: true });
    }
});
