import { createFileRoute } from '@tanstack/react-router';

// shortcut: an empty tab, until a later slice of the screens stack draws it.
export const Route = createFileRoute('/projects/$projectId/settings')({ component: () => null });
