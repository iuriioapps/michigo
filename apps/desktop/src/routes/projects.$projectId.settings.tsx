import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, getRouteApi, useNavigate } from '@tanstack/react-router';
import { useRef, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { SettingRow, SettingsGroup, SettingsLayout } from '@/components/patterns/settings-layout';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Radio, RadioGroup } from '@/components/ui/radio';
import { globalTarget } from '@/fake/projects';
import { errorCode } from '@/lib/error-code';
import { textLang } from '@/lib/lang';
import { orpc } from '@/lib/rpc';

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
    const [counting, setCounting] = useState(current.counting);
    const [target, setTarget] = useState(
        current.targetSetOn === 'project' ? String(current.target) : ''
    );
    const [deleteOpen, setDeleteOpen] = useState(false);
    const targetRef = useRef<HTMLInputElement>(null);
    const sources = t('projects.sources', { count: current.sourceCount });
    const deleteBody =
        current.lists === 0
            ? t('projectSettings.deleteSources', { sources })
            : t('projectSettings.deleteBody', {
                  sources,
                  lists: t('projectSettings.lists', { count: current.lists })
              });
    const queryClient = useQueryClient();
    const remove = useMutation(
        orpc.projects.delete.mutationOptions({
            onSuccess: async () => {
                // Now, and not with the refresh that follows: that one can fail and leave it listed.
                queryClient.setQueryData(orpc.projects.list.queryKey(), list =>
                    list?.filter(item => item.id !== current.id)
                );
                await navigate({ to: '/', replace: true });
                // The button that opened the dialog went with the page.
                document.querySelector<HTMLElement>('main button')?.focus();
            }
        })
    );
    // shortcut: nothing reads this yet, until words are stored and a delete can take them along (#170).
    const [alsoWords, setAlsoWords] = useState(false);

    return (
        // The padding keeps focus rings inside the scroll box, which clips at its edges.
        <SettingsLayout className="-mx-1 overflow-y-auto px-1">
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
                        <label className="inline-flex items-center gap-2 text-sm">
                            <Radio value="pooled" />
                            {t('projectSettings.pooled')}
                        </label>
                        <label className="inline-flex items-center gap-2 text-sm">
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
                            {/* shortcut: any text is accepted, until the Project feature validates 1 to 100. */}
                            <Input
                                ref={targetRef}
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
                                    // The button disables itself, so focus moves to the emptied field.
                                    targetRef.current?.focus();
                                }}
                            >
                                {t('projectSettings.useGlobal')}
                            </Button>
                        </div>
                    }
                />
            </SettingsGroup>
            <SettingsGroup heading={t('projectSettings.delete')}>
                <div className="flex flex-col gap-1 text-sm">
                    <p>{deleteBody}</p>
                    <p>{t('projectSettings.wordBankKept')}</p>
                </div>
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
                    remove.reset();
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
                pending={remove.isPending}
                pendingLabel={t('projectSettings.deleting')}
                onConfirm={() => {
                    remove.mutate({ id: current.id });
                }}
            >
                <p>{deleteBody}</p>
                {current.listWords === 0 ? null : (
                    <p>
                        {t('projectSettings.deleteHeld', {
                            count: current.lists,
                            words: t('projectSettings.words', { count: current.listWords })
                        })}
                    </p>
                )}
                <p>{t('projectSettings.wordBankKept')}</p>
                {current.orphanWords === 0 ? null : (
                    <label className="flex items-start gap-2">
                        <Checkbox checked={alsoWords} onCheckedChange={setAlsoWords} />
                        {t('projectSettings.alsoWords', { count: current.orphanWords })}
                    </label>
                )}
                {remove.isError ? (
                    <p role="alert" className="text-danger">
                        {t('errors.inline', { code: errorCode(remove.error) })}
                    </p>
                ) : null}
            </ConfirmDialog>
        </SettingsLayout>
    );
}
