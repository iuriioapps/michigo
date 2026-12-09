import { useMutation, useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { Download, ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { SettingRow, SettingsGroup } from '@/components/patterns/settings-layout';
import { Badge } from '@/components/ui/badge';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { TextLink } from '@/components/ui/link';
import { Switch } from '@/components/ui/switch';
import { useToastManager } from '@/components/ui/toast';
import { credits, tokenizerBuild } from '@/fake/about';
import { latestRelease, useUpdateStatus, type UpdateStatus } from '@/fake/update';
import { errorCode } from '@/lib/error-code';
import { folderErrorText } from '@/lib/folder-error';
import { orpc } from '@/lib/rpc';

export const Route = createFileRoute('/settings/about')({ component: About });

function DetailRow({ label, value }: { label: string; value: string }) {
    return (
        <div className="flex items-baseline justify-between gap-4 text-sm">
            <span className="text-muted">{label}</span>
            <span className="font-mono">{value}</span>
        </div>
    );
}

/**
 * About Michigo: the version from main, updates, troubleshooting and the credits of installed data.
 * shortcut: the update state, the tokenizer line and the credits are fixtures, until the update
 * check and Reference data report them.
 */
function About() {
    const { t } = useTranslation();
    const toasts = useToastManager();
    const info = useQuery(orpc.app.info.queryOptions());
    const showLogs = useMutation(
        orpc.folders.showLogs.mutationOptions({
            meta: { refresh: false },
            onError: error => {
                toasts.add({
                    title: folderErrorText(t, error),
                    type: 'error'
                });
            }
        })
    );
    const [checkOnStart, setCheckOnStart] = useState(true);
    const update = useUpdateStatus();

    return (
        <>
            <SettingsGroup heading={t('settings.about.heading')}>
                {info.isError ? (
                    <p className="text-sm text-danger">
                        {t('errors.inline', { code: errorCode(info.error) })}
                    </p>
                ) : info.data === undefined ? (
                    <p className="text-sm text-muted">{t('common.loading')}</p>
                ) : (
                    <>
                        <p className="text-sm">
                            {t('settings.about.version', { version: info.data.version })}
                        </p>
                        <UpdateState status={update} version={info.data.version} />
                    </>
                )}
                <SettingRow
                    label={t('settings.about.checkOnStart')}
                    description={
                        update === 'available'
                            ? `${t('settings.about.checkOnStartDescription')} ${t('settings.about.downloadNote')}`
                            : t('settings.about.checkOnStartDescription')
                    }
                    control={<Switch checked={checkOnStart} onCheckedChange={setCheckOnStart} />}
                />
                <p className="text-sm text-muted">
                    {t('settings.about.tokenizer', { build: tokenizerBuild })}
                </p>
            </SettingsGroup>
            <SettingsGroup heading={t('settings.about.troubleshooting')}>
                <p className="text-sm">{t('settings.about.report')}</p>
                <div className="flex gap-2">
                    <Button
                        onClick={() => {
                            toasts.add({ title: t('settings.about.copied'), type: 'success' });
                        }}
                    >
                        {t('settings.about.copyDiagnostics')}
                    </Button>
                    <Button
                        disabled={showLogs.isPending}
                        onClick={() => {
                            showLogs.mutate(undefined);
                        }}
                    >
                        {t('settings.about.openLogs')}
                    </Button>
                    {/* Main stops the navigation and opens the page in the browser. */}
                    <TextLink
                        href="https://github.com/iuriioapps/michigo/issues"
                        className="self-center"
                    >
                        {t('settings.about.reportLink')}
                    </TextLink>
                </div>
                <p className="text-sm text-muted">{t('settings.about.diagnosticsNote')}</p>
            </SettingsGroup>
            <SettingsGroup heading={t('settings.runtime')}>
                {info.data === undefined ? (
                    // The error itself shows once, at the top of About.
                    <p className="text-sm text-muted">
                        {info.isError ? t('settings.about.noRuntime') : t('common.loading')}
                    </p>
                ) : (
                    <div className="flex flex-col gap-2">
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
                            <DetailRow label={t('settings.electron')} value={info.data.electron} />
                        )}
                    </div>
                )}
                <p className="text-sm text-muted">{t('settings.modulesDescription')}</p>
                <ul className="flex flex-col gap-2">
                    {info.data?.modules.map(module => (
                        <li
                            key={module.name}
                            className="flex items-center justify-between gap-4 text-sm"
                        >
                            <span className="font-mono">{module.name}</span>
                            <span className="flex items-center gap-3">
                                <span className="font-mono text-muted">{module.version}</span>
                                <Badge tone="muted">
                                    {t(`settings.moduleStatus.${module.status}`)}
                                </Badge>
                            </span>
                        </li>
                    ))}
                </ul>
            </SettingsGroup>
            <SettingsGroup heading={t('settings.about.credits')}>
                <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
                    {credits.map(credit => (
                        <div key={credit.name} className="contents">
                            <dt className="font-medium text-heading">{credit.name}</dt>
                            <dd className="text-muted">{credit.license}</dd>
                        </div>
                    ))}
                </dl>
            </SettingsGroup>
        </>
    );
}

/** What the update check found: up to date, a new release to download, or a failed check. */
function UpdateState({ status, version }: { status: UpdateStatus; version: string }) {
    const { t } = useTranslation();

    switch (status) {
        case 'available': {
            return (
                <Banner
                    tone="info"
                    icon={Download}
                    title={t('settings.about.available', { version: latestRelease.version })}
                    action={
                        <Button
                            variant="primary"
                            size="sm"
                            onClick={() => {
                                // Main opens the release page in the browser.
                                window.open(latestRelease.url);
                            }}
                        >
                            {t('settings.about.download')}
                            <ExternalLink />
                        </Button>
                    }
                >
                    {t('settings.about.availableBody')}{' '}
                    <TextLink href={latestRelease.installUrl}>
                        {t('settings.about.howToInstall')}
                    </TextLink>
                </Banner>
            );
        }
        case 'failed': {
            return <Banner tone="error">{t('settings.about.checkFailed')}</Banner>;
        }
        default: {
            return (
                <div className="flex flex-col gap-1">
                    <p className="font-medium text-heading">{t('settings.about.upToDate')}</p>
                    <p className="text-sm text-muted">{t('settings.about.latest', { version })}</p>
                </div>
            );
        }
    }
}
