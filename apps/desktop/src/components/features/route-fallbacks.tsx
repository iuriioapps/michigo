import { useMutation, useQueryErrorResetBoundary } from '@tanstack/react-query';
import { Link, type ErrorComponentProps, useRouter } from '@tanstack/react-router';
import { useEffect } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { PageHeader } from '@/components/patterns/page-header';
import { Button, buttonClasses } from '@/components/ui/button';
import { TextLink } from '@/components/ui/link';
import { useToastManager } from '@/components/ui/toast';
import { errorCode } from '@/lib/error-code';
import { folderErrorText } from '@/lib/folder-error';
import { orpc } from '@/lib/rpc';

const reportUrl = 'https://github.com/iuriioapps/michigo/issues';

/** Shown in the content pane when a route throws, so the sidebar stays usable. */
export function RouteError({
    error,
    reset,
    pending = false,
    body
}: ErrorComponentProps & {
    /** While Try again runs: it keeps the focus and ignores a repeat. */
    pending?: boolean;
    /** What happened and what to do, where there is no other screen to go to. */
    body?: string;
}) {
    const { t } = useTranslation();
    const router = useRouter();
    const queryErrors = useQueryErrorResetBoundary();
    const toasts = useToastManager();
    const showLogs = useMutation(
        orpc.folders.showLogs.mutationOptions({
            meta: { refresh: false },
            onError: failure => {
                toasts.add({ title: folderErrorText(t, failure), type: 'error' });
            }
        })
    );

    // Without this, a failed suspense query throws again on the retry render.
    useEffect(() => {
        queryErrors.reset();
    }, [queryErrors]);

    return (
        <>
            <PageHeader
                title={t('routes.errorTitle')}
                description={body ?? t('routes.errorBody')}
                actions={
                    <Button
                        aria-disabled={pending || undefined}
                        aria-busy={pending || undefined}
                        onClick={() => {
                            if (pending) {
                                return;
                            }
                            reset();
                            // Runs the loaders again, so a route that failed to load gets another try.
                            void router.invalidate();
                        }}
                    >
                        {t('routes.tryAgain')}
                    </Button>
                }
            />
            <div className="flex flex-col gap-3 px-8 pb-8">
                <div className="flex flex-wrap gap-2">
                    <Button
                        // shortcut: confirms only, as About does, until #164 copies the diagnostics.
                        onClick={() => {
                            toasts.add({ title: t('settings.about.copied'), type: 'success' });
                        }}
                    >
                        {t('routes.copyDiagnostics')}
                    </Button>
                    <Button
                        disabled={showLogs.isPending}
                        onClick={() => {
                            showLogs.mutate(undefined);
                        }}
                    >
                        {t('routes.openLogs')}
                    </Button>
                </div>
                <p className="text-sm">
                    <Trans
                        i18nKey="routes.errorReport"
                        components={{ report: <TextLink href={reportUrl} /> }}
                    />
                </p>
                <p className="text-sm text-muted">{t('errors.code', { code: errorCode(error) })}</p>
            </div>
        </>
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
