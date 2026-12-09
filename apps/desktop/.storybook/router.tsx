import {
    RouterProvider,
    createMemoryHistory,
    createRootRoute,
    createRouter
} from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';

function StoryRouter({ Story }: { Story: () => ReactNode }) {
    const [router] = useState(() =>
        createRouter({
            routeTree: createRootRoute({ component: Story }),
            history: createMemoryHistory()
        })
    );

    return <RouterProvider router={router} />;
}

/**
 * A memory router around a story, for a component that renders a `<Link>` or reads the router.
 * The story is the only route, so a link renders its href and goes nowhere.
 */
export function withRouter(Story: () => ReactNode) {
    return <StoryRouter Story={Story} />;
}
