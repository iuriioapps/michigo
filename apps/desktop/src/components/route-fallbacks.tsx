import { useQueryErrorResetBoundary } from '@tanstack/react-query';
import { Link, type ErrorComponentProps, useRouter } from '@tanstack/react-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { PageHeader } from '@/components/patterns/page-header';
import { Button, buttonClasses } from '@/components/ui/button';
import { errorCode } from '@/lib/error-code';

/** Shown in the content pane when a route throws, so the sidebar stays usable. */
export function RouteError({ error, reset }: ErrorComponentProps) {
    const { t } = useTranslation();
    const router = useRouter();
    const queryErrors = useQueryErrorResetBoundary();

    // Without this, a failed suspense query throws again on the retry render.
    useEffect(() => {
        queryErrors.reset();
    }, [queryErrors]);

    return (
        <PageHeader
            title={t('routes.errorTitle')}
            description={t('errors.code', { code: errorCode(error) })}
            actions={
                <Button
                    onClick={() => {
                        reset();
                        // Runs the loaders again, so a route that failed to load gets another try.
                        void router.invalidate();
                    }}
                >
                    {t('routes.tryAgain')}
                </Button>
            }
        />
    );
}

/** Shown while a route's loader runs past `defaultPendingMs`: quiet, so a short wait does not flash. */
export function RoutePending() {
    const { t } = useTranslation();

    return <PageHeader title={t('common.loading')} />;
}

export function RouteNotFound() {
    const { t } = useTranslation();

    return (
        <PageHeader
            title={t('routes.notFoundTitle')}
            description={t('routes.notFoundDescription')}
            actions={
                <Link to="/" className={buttonClasses()}>
                    {t('routes.backToProjects')}
                </Link>
            }
        />
    );
}
