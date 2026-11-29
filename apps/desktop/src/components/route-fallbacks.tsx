import { useQueryErrorResetBoundary } from '@tanstack/react-query';
import { Link, type ErrorComponentProps, useRouter } from '@tanstack/react-router';
import { useEffect } from 'react';

import { PageHeader } from '@/components/page-header';
import { Button, buttonClasses } from '@/components/ui/button';

/** Shown in the content pane when a route throws, so the sidebar stays usable. */
export function RouteError({ error, reset }: ErrorComponentProps) {
    const router = useRouter();
    const queryErrors = useQueryErrorResetBoundary();

    // Without this, a failed suspense query throws again on the retry render.
    useEffect(() => {
        queryErrors.reset();
    }, [queryErrors]);

    return (
        <PageHeader
            title="Something went wrong"
            description={error instanceof Error ? error.message : String(error)}
        >
            <Button
                variant="outline"
                onClick={() => {
                    reset();
                    // Runs the loaders again, so a route that failed to load gets another try.
                    void router.invalidate();
                }}
            >
                Try again
            </Button>
        </PageHeader>
    );
}

/** Shown while a route's loader runs past `defaultPendingMs`: quiet, so a short wait does not flash. */
export function RoutePending() {
    return <PageHeader title="Loading…" />;
}

export function RouteNotFound() {
    return (
        <PageHeader title="Page not found" description="Nothing lives at this address.">
            <Link to="/" className={buttonClasses({ variant: 'outline' })}>
                Back to projects
            </Link>
        </PageHeader>
    );
}
