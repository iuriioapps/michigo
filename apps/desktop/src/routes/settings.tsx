import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { PageHeader } from '@/components/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { errorCode } from '@/lib/error-code';
import { orpc } from '@/lib/rpc';

export const Route = createFileRoute('/settings')({ component: SettingsPage });

function DetailRow({ label, value }: { label: string; value: string }) {
    return (
        <div className="flex items-baseline justify-between gap-4 text-sm">
            <span className="text-muted-foreground">{label}</span>
            <span className="font-mono">{value}</span>
        </div>
    );
}

function SettingsPage() {
    const { t } = useTranslation();
    const queryClient = useQueryClient();
    const info = useQuery(orpc.app.info.queryOptions());

    return (
        <>
            <PageHeader title={t('settings.title')} description={t('settings.description')}>
                <Button
                    variant="outline"
                    disabled={info.isFetching}
                    onClick={() => {
                        void queryClient.invalidateQueries({ queryKey: orpc.app.info.key() });
                    }}
                >
                    <RefreshCw className={info.isFetching ? 'animate-spin' : undefined} />
                    {t('settings.refresh')}
                </Button>
            </PageHeader>

            <div className="flex max-w-2xl flex-col gap-4 px-8 pb-8">
                <section className="surface flex flex-col gap-2 p-4">
                    <h2 className="font-heading text-base font-medium">{t('settings.runtime')}</h2>
                    {info.isPending ? (
                        <p className="text-sm text-muted-foreground">{t('common.loading')}</p>
                    ) : null}
                    {info.isError ? (
                        <p className="text-sm text-destructive">
                            {t('errors.inline', { code: errorCode(info.error) })}
                        </p>
                    ) : null}
                    {info.data === undefined ? null : (
                        <>
                            <DetailRow
                                label={t('settings.app')}
                                value={t('settings.appVersion', {
                                    app: info.data.app,
                                    version: info.data.version
                                })}
                            />
                            <DetailRow label={t('settings.node')} value={info.data.node} />
                            <DetailRow label={t('settings.platform')} value={info.data.platform} />
                            {info.data.electron === undefined ? null : (
                                <DetailRow
                                    label={t('settings.electron')}
                                    value={info.data.electron}
                                />
                            )}
                        </>
                    )}
                </section>

                <section className="surface flex flex-col gap-2 p-4">
                    <h2 className="font-heading text-base font-medium">{t('settings.modules')}</h2>
                    <p className="text-sm text-muted-foreground">
                        {t('settings.modulesDescription')}
                    </p>
                    <ul className="flex flex-col gap-2">
                        {info.data?.modules.map(module => (
                            <li
                                key={module.name}
                                className="flex items-center justify-between gap-4 text-sm"
                            >
                                <span className="font-mono">{module.name}</span>
                                <span className="flex items-center gap-3">
                                    <span className="font-mono text-muted-foreground">
                                        {module.version}
                                    </span>
                                    <Badge variant="muted">
                                        {t(`settings.moduleStatus.${module.status}`)}
                                    </Badge>
                                </span>
                            </li>
                        ))}
                    </ul>
                </section>
            </div>
        </>
    );
}
