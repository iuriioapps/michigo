import type { Theme } from '@michigo/core/schemas';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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
import { errorCode } from '@/lib/error-code';
import { folderErrorText } from '@/lib/folder-error';
import { readingDefaults, useReadingOptions } from '@/lib/reading-options';
import { orpc } from '@/lib/rpc';

export const Route = createFileRoute('/settings/general')({ component: General });

const themes: Theme[] = ['light', 'dark', 'system'];

/**
 * General settings: theme, the shared Reading options, the global Coverage target, two word detail
 * switches and the data folder.
 * shortcut: every value but the theme and the target lives in this page, until the Settings feature stores them in main.
 */
function General() {
    const { t } = useTranslation();
    const toasts = useToastManager();
    const queryClient = useQueryClient();
    // Only while the learner changes it.
    const [draft, setDraft] = useState<number>();
    const [jlpt, setJlpt] = useState(true);
    const [pitch, setPitch] = useState(true);
    const [options, setOptions] = useReadingOptions();
    const settings = useQuery(orpc.settings.get.queryOptions());
    const showError = (error: unknown) => {
        toasts.add({ title: t('errors.inline', { code: errorCode(error) }), type: 'error' });
    };
    const save = useMutation(orpc.settings.set.mutationOptions({ onError: showError }));
    const saveTarget = useMutation(
        orpc.settings.set.mutationOptions({
            // Quick steps save in the order they were made.
            scope: { id: 'settings.coverageTarget' },
            onError: showError,
            onSuccess: (_data, saved) => {
                queryClient.setQueryData(
                    orpc.settings.get.queryKey(),
                    old => old && { ...old, ...saved }
                );
            },
            // The saved value is on the page now, or the last one again after a failure.
            onSettled: (_data, _error, { coverageTarget }) => {
                setDraft(current => (current === coverageTarget ? undefined : current));
            }
        })
    );
    const target = draft ?? settings.data?.coverageTarget;
    const settingsError = settings.isError ? (
        <p className="text-sm text-danger">
            {t('errors.inline', { code: errorCode(settings.error) })}
        </p>
    ) : null;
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
                            settingsError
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
                        target === undefined ? (
                            settingsError
                        ) : (
                            <NumberStepper
                                label={t('settings.general.target')}
                                min={1}
                                max={100}
                                value={target}
                                // An emptied field keeps the last target.
                                onValueChange={value => {
                                    if (value !== null) {
                                        setDraft(Math.round(value));
                                    }
                                }}
                                // Not on every step of a button that the mouse holds down.
                                onValueCommitted={value => {
                                    if (value === null) {
                                        setDraft(undefined);

                                        return;
                                    }
                                    const coverageTarget = Math.round(value);

                                    setDraft(coverageTarget);
                                    saveTarget.mutate({ coverageTarget });
                                }}
                                onKeyDown={event => {
                                    // The field commits when it loses the focus. Enter in an IME
                                    // composition picks a candidate.
                                    if (
                                        event.key === 'Enter' &&
                                        !event.nativeEvent.isComposing &&
                                        event.target instanceof HTMLElement
                                    ) {
                                        event.target.blur();
                                        event.target.focus();
                                    }
                                }}
                                format={{ style: 'unit', unit: 'percent' }}
                            />
                        )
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
