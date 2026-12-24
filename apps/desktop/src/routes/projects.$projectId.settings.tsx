import { PROJECT_NAME_MAX_LENGTH } from '@michigo/core/schemas';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, getRouteApi, useNavigate, useRouter } from '@tanstack/react-router';
import { useRef, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { SettingRow, SettingsGroup, SettingsLayout } from '@/components/patterns/settings-layout';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Radio, RadioGroup } from '@/components/ui/radio';
import { useToastManager } from '@/components/ui/toast';
import { fakeProject, globalTarget } from '@/fake/projects';
import { errorCode } from '@/lib/error-code';
import { textLang } from '@/lib/lang';
import { orpc } from '@/lib/rpc';

import { useProjectCoverage } from './-components/project-coverage';

export const Route = createFileRoute('/projects/$projectId/settings')({
    component: ProjectSettingsTab
});

const project = getRouteApi('/projects/$projectId');

// shortcut: the Coverage options live in component state, and a stored Project cannot change them,
// until Coverage stores them in main (#169).
function ProjectSettingsTab() {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const { project: current } = useProjectCoverage(project.useLoaderData());
    // Only what the learner typed. A name that arrives later, from a save this page did not start, then shows.
    const [draft, setDraft] = useState<string>();
    const name = draft ?? current.name;
    const [counting, setCounting] = useState(current.counting);
    const [target, setTarget] = useState(
        current.targetSetOn === 'project' ? String(current.target) : ''
    );
    const [deleteOpen, setDeleteOpen] = useState(false);
    const targetRef = useRef<HTMLInputElement>(null);
    const sources =
        current.sourceCount === undefined
            ? t('projectSettings.allSources')
            : t('projects.sources', { count: current.sourceCount });
    const deleteBody =
        current.lists === 0
            ? t('projectSettings.deleteSources', { sources })
            : t('projectSettings.deleteBody', {
                  sources,
                  lists: t('projectSettings.lists', { count: current.lists })
              });
    const queryClient = useQueryClient();
    const router = useRouter();
    const toasts = useToastManager();
    const rename = useMutation(
        orpc.projects.rename.mutationOptions({
            // Two quick edits save in the order they were made.
            scope: { id: 'projects.rename' },
            onSuccess: async (_data, { id, name: saved }) => {
                queryClient.setQueryData(orpc.projects.list.queryKey(), list =>
                    list?.map(item => (item.id === id ? { ...item, name: saved } : item))
                );
                // The page header shows what the loader returned.
                await router.invalidate();
                setDraft(typed => (typed === saved ? undefined : typed));
            },
            // A toast, because leaving the tab also saves, and a line here would move Delete Project
            // away from the click that left the field.
            onError: error => {
                toasts.add({
                    title: t('errors.inline', { code: errorCode(error) }),
                    type: 'error'
                });
            }
        })
    );
    // shortcut: a name typed just before the app quits is lost, until a page can save while it closes.
    const saveName = () => {
        if (draft === undefined) {
            return;
        }
        const next = draft.trim();
        const last = rename.isPending ? rename.variables.name : current.name;

        // A Project always has a name, so an emptied field goes back to the last one.
        setDraft(next === '' ? last : next);
        if (next !== '' && next !== last) {
            rename.mutate({ id: current.id, name: next });
        }
    };
    const coverageFixed = fakeProject(current.id) === undefined;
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
                        aria-busy={rename.isPending || undefined}
                        lang={textLang(name)}
                        maxLength={PROJECT_NAME_MAX_LENGTH}
                        value={name}
                        onChange={event => {
                            setDraft(event.target.value);
                        }}
                        onBlur={saveName}
                        onKeyDown={event => {
                            // Enter in an IME composition picks a candidate.
                            if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                                saveName();
                            }
                        }}
                    />
                </Field>
            </SettingsGroup>
            <SettingsGroup heading={t('projectSettings.coverage')}>
                {coverageFixed ? (
                    <p className="text-sm text-muted">{t('projectSettings.coverageLater')}</p>
                ) : null}
                <SettingRow
                    label={t('projectSettings.counting')}
                    description={t('projectSettings.countingDescription')}
                    fieldset
                >
                    <RadioGroup
                        disabled={coverageFixed}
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
                                disabled={coverageFixed}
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
