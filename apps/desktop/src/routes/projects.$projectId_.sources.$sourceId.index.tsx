import { createFileRoute, redirect } from '@tanstack/react-router';

// A Source opens in the Reader.
export const Route = createFileRoute('/projects/$projectId_/sources/$sourceId/')({
    beforeLoad: ({ params }) => {
        throw redirect({
            to: '/projects/$projectId/sources/$sourceId/reader',
            params,
            replace: true
        });
    }
});
