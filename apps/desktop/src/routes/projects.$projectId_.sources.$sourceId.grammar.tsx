import { createFileRoute } from '@tanstack/react-router';

// shortcut: an empty tab, until the Grammar slice of the screens stack draws it.
export const Route = createFileRoute('/projects/$projectId_/sources/$sourceId/grammar')({
    component: () => null
});
