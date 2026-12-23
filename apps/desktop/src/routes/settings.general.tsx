import type { Theme } from '@michigo/core/schemas';
import { useMutation, useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ReadingOptions } from '@/components/patterns/reading-options';
import { SettingRow, SettingsGroup } from '@/components/patterns/settings-layout';
import { Button } from '@/components/ui/button';
import { NumberStepper } from '@/components/ui/number-stepper';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Switch } from '@/components/ui/switch';
import { useToastManager } from '@/components/ui/toast';
import { globalTarget } from '@/fake/projects';
import { errorCode } from '@/lib/error-code';
import { folderErrorText } from '@/lib/folder-error';
import { readingDefaults, useReadingOptions } from '@/lib/reading-options';
import { orpc } from '@/lib/rpc';

export const Route = createFileRoute('/settings/general')({ component: General });

const themes: Theme[] = ['light', 'dark', 'system'];

/**
 * General settings: theme, the shared Reading options, the global Coverage target, two word detail
 * switches and the data folder.
 * shortcut: every value but the theme lives in this page, until the Settings feature stores them in main.
 */
function General() {
    const { t } = useTranslation();
    const toasts = useToastManager();
    const [target, setTarget] = useState(globalTarget);
    const [jlpt, setJlpt] = useState(true);
    const [pitch, setPitch] = useState(true);
    const [options, setOptions] = useReadingOptions();
    const settings = useQuery(orpc.settings.get.queryOptions());
    const save = useMutation(
        orpc.settings.set.mutationOptions({
            onError: error => {
                toasts.add({
                    title: t('errors.inline', { code: errorCode(error) }),
                    type: 'error'
                });
            }
        })
    );
    // The choice shows at once, and goes back when it could not be saved.
    const theme = (save.isPending ? save.variables.theme : undefined) ?? settings.data?.theme;
    const folder = useQuery(orpc.folders.data.queryOptions());
    const info = useQuery(orpc.app.info.queryOptions());
    // The file manager's own name where it has one; `platform` is such as `darwin-arm64`.
    const os = info.data?.platform.split('-')[0];
    const fileManager = os === 'darwin' || os === 'win32' ? os : 'other';
    const showFolder = useMutation(
        orpc.folders.showData.mutationOptions({
            meta: { refresh: false },
            onError: error => {
                toasts.add({
                    title: folderErrorText(t, error),
                    type: 'error'
                });
            }
        })
    );

    return (
        <>
            <SettingsGroup heading={t('settings.general.appearance')}>
                <SettingRow
                    label={t('settings.general.theme')}
                    description={t('settings.general.themeDescription')}
                    // oxlint-disable-next-line react/no-unstable-nested-components -- a render prop SettingRow calls with its label and description ids
                    control={aria =>
                        theme === undefined ? (
                            settings.isError ? (
                                <p className="text-sm text-danger">
                                    {t('errors.inline', { code: errorCode(settings.error) })}
                                </p>
                            ) : null
                        ) : (
                            <SegmentedControl<Theme>
                                {...aria}
                                value={theme}
                                onChange={value => {
                                    save.mutate({ theme: value });
                                }}
                                options={themes.map(item => ({
                                    value: item,
                                    label: t(`settings.general.themes.${item}`)
                                }))}
                            />
                        )
                    }
                />
                <SettingRow
                    label={t('settings.general.readerText')}
                    description={t('settings.general.readerTextDescription')}
                    // A fieldset, not a Field: a Field would name the popover's switches after this row.
                    fieldset
                    control={
                        // The same options the reader's header changes.
                        <ReadingOptions
                            values={options}
                            defaults={readingDefaults}
                            jlptListActive
                            onChange={setOptions}
                            onReset={() => {
                                setOptions(readingDefaults);
                            }}
                            trigger={<Button>{t('settings.general.readingOptions')}</Button>}
                        />
                    }
                />
            </SettingsGroup>
            <SettingsGroup heading={t('settings.general.coverage')}>
                <SettingRow
                    label={t('settings.general.target')}
                    description={t('settings.general.targetDescription')}
                    control={
                        <NumberStepper
                            label={t('settings.general.target')}
                            min={1}
                            max={100}
                            value={target}
                            // An emptied field keeps the last target.
                            onValueChange={value => {
                                if (value !== null) {
                                    setTarget(value);
                                }
                            }}
                            format={{ style: 'unit', unit: 'percent' }}
                        />
                    }
                />
                <SettingRow
                    label={t('settings.general.jlpt')}
                    description={t('settings.general.jlptDescription')}
                    control={<Switch checked={jlpt} onCheckedChange={setJlpt} />}
                />
            </SettingsGroup>
            <SettingsGroup heading={t('settings.general.wordDetail')}>
                <SettingRow
                    label={t('settings.general.pitch')}
                    description={t('settings.general.pitchDescription')}
                    control={<Switch checked={pitch} onCheckedChange={setPitch} />}
                />
            </SettingsGroup>
            <SettingsGroup heading={t('settings.general.dataFolder')}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <code className="font-mono text-sm">
                        {folder.isError
                            ? t('errors.inline', { code: errorCode(folder.error) })
                            : (folder.data?.path ?? t('common.loading'))}
                    </code>
                    <Button
                        // A repeat while the file manager opens is ignored.
                        disabled={showFolder.isPending}
                        onClick={() => {
                            showFolder.mutate(undefined);
                        }}
                    >
                        {t(`settings.general.showFolder.${fileManager}`)}
                    </Button>
                </div>
                <p className="text-sm text-muted">{t('settings.general.dataFolderNote')}</p>
            </SettingsGroup>
        </>
    );
}
