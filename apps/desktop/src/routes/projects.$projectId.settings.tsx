import { createFileRoute, getRouteApi, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { SettingRow, SettingsGroup, SettingsLayout } from '@/components/patterns/settings-layout';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Radio, RadioGroup } from '@/components/ui/radio';
import { globalTarget } from '@/fake/projects';
import { textLang } from '@/lib/lang';

export const Route = createFileRoute('/projects/$projectId/settings')({
    component: ProjectSettingsTab
});

const project = getRouteApi('/projects/$projectId');

// shortcut: every value lives in component state, until the Project feature stores it in main.
function ProjectSettingsTab() {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const current = project.useLoaderData();
    const [name, setName] = useState(current.name);
    const [counting, setCounting] = useState<'pooled' | 'average'>('pooled');
    const [target, setTarget] = useState(
        current.targetSetOn === 'project' ? String(current.target) : ''
    );
    const [deleteOpen, setDeleteOpen] = useState(false);
    const [alsoWords, setAlsoWords] = useState(false);

    return (
        <SettingsLayout className="overflow-y-auto">
            <SettingsGroup heading={t('projectSettings.project')}>
                <Field label={t('projectSettings.name')} className="max-w-90">
                    <Input
                        lang={textLang(name)}
                        value={name}
                        onChange={event => {
                            setName(event.target.value);
                        }}
                    />
                </Field>
            </SettingsGroup>
            <SettingsGroup heading={t('projectSettings.coverage')}>
                <SettingRow
                    label={t('projectSettings.counting')}
                    description={t('projectSettings.countingDescription')}
                    fieldset
                >
                    <RadioGroup
                        value={counting}
                        onValueChange={value => {
                            setCounting(value === 'average' ? 'average' : 'pooled');
                        }}
                    >
                        <label className="inline-flex items-center gap-2 text-[13px]">
                            <Radio value="pooled" />
                            {t('projectSettings.pooled')}
                        </label>
                        <label className="inline-flex items-center gap-2 text-[13px]">
                            <Radio value="average" />
                            {t('projectSettings.average')}
                        </label>
                    </RadioGroup>
                </SettingRow>
                <SettingRow
                    label={t('projectSettings.target')}
                    description={t('projectSettings.targetDescription', { value: globalTarget })}
                    control={
                        <div className="flex items-center gap-2">
                            <Input
                                size="sm"
                                inputMode="numeric"
                                className="w-17.5 text-right"
                                placeholder={t('projectSettings.percent', { value: globalTarget })}
                                value={target}
                                onChange={event => {
                                    setTarget(event.target.value);
                                }}
                            />
                            <Button
                                variant="ghost"
                                size="sm"
                                disabled={target === ''}
                                onClick={() => {
                                    setTarget('');
                                }}
                            >
                                {t('projectSettings.useGlobal')}
                            </Button>
                        </div>
                    }
                />
            </SettingsGroup>
            <SettingsGroup heading={t('projectSettings.delete')}>
                <p className="text-[13px]">
                    {t('projectSettings.deleteDescription', { count: current.sourceCount })}
                </p>
                <Button
                    variant="danger"
                    className="self-start"
                    onClick={() => {
                        setDeleteOpen(true);
                    }}
                >
                    {t('projectSettings.delete')}
                </Button>
            </SettingsGroup>

            <ConfirmDialog
                open={deleteOpen}
                onClose={() => {
                    setDeleteOpen(false);
                    setAlsoWords(false);
                }}
                tone="danger"
                title={
                    <Trans
                        i18nKey="projectSettings.deleteTitle"
                        values={{ name: current.name }}
                        components={{ name: <span lang={textLang(current.name)} /> }}
                    />
                }
                confirmLabel={t('projectSettings.delete')}
                cancelLabel={t('projectSettings.cancel')}
                // shortcut: nothing is deleted; the Project feature deletes it in main.
                onConfirm={() => {
                    setDeleteOpen(false);
                    void navigate({ to: '/' });
                }}
            >
                <p>{t('projectSettings.deleteDescription', { count: current.sourceCount })}</p>
                <label className="flex items-start gap-2">
                    <Checkbox checked={alsoWords} onCheckedChange={setAlsoWords} />
                    {t('projectSettings.alsoWords', { count: 412 })}
                </label>
            </ConfirmDialog>
        </SettingsLayout>
    );
}
