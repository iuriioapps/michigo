import { PROJECT_NAME_MAX_LENGTH } from '@michigo/core/schemas';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, getRouteApi, useNavigate, useRouter } from '@tanstack/react-router';
import { useRef, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { SettingRow, SettingsGroup, SettingsLayout } from '@/components/patterns/settings-layout';
import { LoadError } from '@/components/features/load-error';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Radio, RadioGroup } from '@/components/ui/radio';
import { useToastManager } from '@/components/ui/toast';
import { fakeProject } from '@/fake/projects';
import { errorCode } from '@/lib/error-code';
import { textLang } from '@/lib/lang';
import { orpc } from '@/lib/rpc';

import { useProjectCoverage } from './-components/project-coverage';

export const Route = createFileRoute('/projects/$projectId/settings')({
    component: ProjectSettingsTab
});

const project = getRouteApi('/projects/$projectId');

/** The target that the learner typed, `null` for none, or `undefined` when it is no percent. */
function targetIn(text: string): number | null | undefined {
    // NFKC turns full-width digits into plain ones.
    const typed = text.normalize('NFKC').trim().replace(/%$/, '').trim();
    const value = Number(typed);

    return typed === ''
        ? null
        : /^\d{1,3}$/.test(typed) && value >= 1 && value <= 100
          ? value
          : undefined;
}

function ProjectSettingsTab() {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const { project: current, query: coverage } = useProjectCoverage(project.useLoaderData());
    // Only what the learner typed. A name that arrives later, from a save this page did not start, then shows.
    const [draft, setDraft] = useState<string>();
    const name = draft ?? current.name;
    // The options of a sample Project change only on this page.
    const sample = fakeProject(current.id) !== undefined;
    const [sampleCounting, setSampleCounting] = useState(current.counting);
    const [targetDraft, setTargetDraft] = useState<string>();
    const [targetInvalid, setTargetInvalid] = useState(false);
    const ownTarget = current.targetSetOn === 'project' ? current.target : null;
    const target = targetDraft ?? (ownTarget === null ? '' : String(ownTarget));
    const settings = useQuery(orpc.settings.get.queryOptions());
    const globalTarget = settings.data?.coverageTarget;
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
    // A toast, because leaving the tab also saves, and a line here would move Delete Project
    // away from the click that left the field.
    const showError = (error: unknown) => {
        toasts.add({ title: t('errors.inline', { code: errorCode(error) }), type: 'error' });
    };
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
            onError: showError
        })
    );
    const options = orpc.coverage.setOptions.mutationOptions({
        scope: { id: 'coverage.setOptions' },
        onError: showError,
        // The refresh waits while another save runs, and the page must not show the old choice until then.
        onSuccess: (_data, { projectId, counting: savedCounting, target: savedTarget }) => {
            queryClient.setQueryData(
                orpc.coverage.ofProject.queryKey({ input: { id: projectId } }),
                old =>
                    old && {
                        ...old,
                        counting: savedCounting ?? old.counting,
                        ...(savedTarget === undefined
                            ? {}
                            : {
                                  target: savedTarget ?? globalTarget ?? old.target,
                                  targetSetOn:
                                      savedTarget === null
                                          ? ('global' as const)
                                          : ('project' as const)
                              })
                    }
            );
        }
    });
    const saveCounting = useMutation(options);
    const saveTarget = useMutation({
        ...options,
        // The page has the saved target now, or goes back to the last one after a failure.
        onSettled: (_data, _error, { target: saved }) => {
            setTargetDraft(typed =>
                typed === undefined || targetIn(typed) === saved ? undefined : typed
            );
        }
    });
    // The choice shows at once, and goes back when it could not be saved.
    const counting = sample
        ? sampleCounting
        : ((saveCounting.isPending ? saveCounting.variables.counting : undefined) ??
          current.counting);
    const setTarget = (text: string) => {
        const next = targetIn(text);
        const last = saveTarget.isPending ? saveTarget.variables.target : ownTarget;

        // The saved target again, perhaps typed in another way, needs no save.
        setTargetDraft(next === ownTarget && !saveTarget.isPending ? undefined : text);
        setTargetInvalid(next === undefined);
        if (next !== undefined && next !== last && !sample) {
            saveTarget.mutate({ projectId: current.id, target: next });
        }
    };
    // shortcut: a name or a target typed just before the app quits is lost, until a page can save while it closes.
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
    // Not before the page knows what is set.
    const coverageFixed = !sample && coverage.data === undefined;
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
    const untouched = useQuery(
        orpc.projects.untouchedWords.queryOptions({
            input: { id: current.id },
            // Read with the page, so the dialog opens with its number.
            enabled: !sample
        })
    );
    const untouchedWords = sample ? current.orphanWords : (untouched.data ?? 0);
    const [ticked, setTicked] = useState(false);
    const countingWords = !sample && untouched.isPending;
    const alsoWords = ticked && untouchedWords > 0;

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
                <SettingRow
                    label={t('projectSettings.counting')}
                    description={t('projectSettings.countingDescription')}
                    fieldset
                >
                    <RadioGroup
                        disabled={coverageFixed}
                        value={counting}
                        onValueChange={value => {
                            const next = value === 'average' ? 'average' : 'pooled';

                            if (sample) {
                                setSampleCounting(next);
                            } else {
                                saveCounting.mutate({ projectId: current.id, counting: next });
                            }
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
                    invalid={targetInvalid}
                    description={
                        targetInvalid ? (
                            <span role="alert" className="text-error">
                                {t('projectSettings.targetInvalid')}
                            </span>
                        ) : globalTarget === undefined ? (
                            t('projectSettings.targetDescriptionPending')
                        ) : (
                            t('projectSettings.targetDescription', { value: globalTarget })
                        )
                    }
                    control={
                        <div className="flex items-center gap-2">
                            <Input
                                ref={targetRef}
                                disabled={coverageFixed}
                                size="sm"
                                inputMode="numeric"
                                className="w-17.5 text-right"
                                placeholder={
                                    globalTarget === undefined
                                        ? undefined
                                        : t('projectSettings.percent', { value: globalTarget })
                                }
                                value={target}
                                aria-busy={saveTarget.isPending || undefined}
                                onChange={event => {
                                    setTargetDraft(event.target.value);
                                    setTargetInvalid(false);
                                }}
                                onBlur={() => {
                                    setTarget(target);
                                }}
                                onKeyDown={event => {
                                    // Enter in an IME composition picks a candidate.
                                    if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                                        setTarget(target);
                                    }
                                }}
                            />
                            <Button
                                variant="ghost"
                                size="sm"
                                disabled={coverageFixed || target === ''}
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
                        setTicked(false);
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
                    remove.mutate({ id: current.id, untouchedWords: alsoWords });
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
                <p>
                    {alsoWords
                        ? t('projectSettings.wordBankLoses', { count: untouchedWords })
                        : t('projectSettings.wordBankKept')}
                </p>
                {sample || remove.isError ? null : <LoadError query={untouched} />}
                {untouchedWords === 0 && !countingWords ? null : (
                    <label className="flex items-start gap-2">
                        <Checkbox
                            checked={alsoWords}
                            disabled={remove.isPending || countingWords}
                            onCheckedChange={setTicked}
                        />
                        {countingWords
                            ? t('projectSettings.alsoWordsPending')
                            : t('projectSettings.alsoWords', { count: untouchedWords })}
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
