import { createFileRoute, redirect } from '@tanstack/react-router';

// Settings opens on General.
export const Route = createFileRoute('/settings/')({
    beforeLoad: () => {
        throw redirect({ to: '/settings/general', replace: true });
    }
});
