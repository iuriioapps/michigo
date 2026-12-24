import type { ImportStep, PlanImportStep } from '@michigo/core/schemas';
import { useMutation } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useToastManager } from '@/components/ui/toast';
import { errorCode } from '@/lib/error-code';
import { pathOf } from '@/lib/file-path';
import { orpc, rpc } from '@/lib/rpc';

import { type Refusal, refusalOf } from './refusal';

type Progress = Pick<Extract<PlanImportStep, { kind: 'progress' }>, 'done' | 'total'>;

/** What a selection becomes, as main planned it. */
export interface Batch extends Omit<Extract<PlanImportStep, { kind: 'plan' }>, 'kind'> {
    readonly projectId: string;
    readonly groupId?: string;
    readonly paths: string[];
}
export type BatchFile = Batch['plan']['files'][number];

interface Run {
    readonly id: string;
    readonly batch: Batch;
    readonly files: readonly BatchFile[];
    /** One for each file that is done, in the order of `files`. */
    readonly results: readonly ImportStep[];
    readonly ended: boolean;
}

export type Import = ReturnType<typeof useImport>;

/**
 * Imports what the learner chose into a Project. One file becomes a Source at once. More than one
 * wait as a `batch` for the learner's choice, and then `run` says how each file went.
 */
export function useImport(projectId: string, onImported: () => void) {
    const { t } = useTranslation();
    const toasts = useToastManager();
    const [refusal, setRefusal] = useState<Refusal>();
    const [name, setName] = useState('');
    // While main reads a selection. The numbers come once it knows them.
    const [planning, setPlanning] = useState<{ progress?: Progress }>();
    const [batch, setBatch] = useState<Batch>();
    const [run, setRun] = useState<Run>();
    const planned = useRef<AbortController>(undefined);
    const imported = () => {
        toasts.add({ title: t('addSource.added'), type: 'success' });
        onImported();
    };

    const add = useMutation(
        orpc.sources.addFile.mutationOptions({
            // Not `onSuccess`, which runs before the lists are read again. Until then another file is ignored.
            onSettled: (_, error) => {
                if (error === null) {
                    imported();
                }
            }
        })
    );
    const execute = useMutation({
        mutationKey: orpc.imports.run.mutationKey(),
        mutationFn: async ({ id, batch: from, files }: Run) => {
            const results: ImportStep[] = [];
            const steps = await rpc.imports.run({
                id,
                projectId: from.projectId,
                groupId: from.groupId,
                paths: from.paths,
                files: files.map(({ id: file, hash }) => ({ id: file, hash }))
            });

            for await (const step of steps) {
                results.push(step);
                setRun(current => current && { ...current, results: [...results] });
            }

            return results;
        },
        // The lists behind the dialog show the new Sources before the summary does.
        onSettled: (results, error, { batch: from, files }) => {
            if (error !== null) {
                setRefusal({ kind: 'failed', code: errorCode(error) });
            }
            // One file that needed no choice of the learner needs no summary.
            if (results?.length === 1 && results[0]?.code === undefined && isOne(from)) {
                imported();
            } else {
                setRun(current => current && { ...current, files, ended: true });
            }
        }
    });
    const cancel = useMutation(
        orpc.imports.cancel.mutationOptions({
            meta: { refresh: false },
            onError: error => {
                setRefusal({ kind: 'failed', code: errorCode(error) });
            }
        })
    );
    const start = (from: Batch, files: readonly BatchFile[]) => {
        const next = { id: crypto.randomUUID(), batch: from, files, results: [], ended: false };

        setRefusal(undefined);
        setRun(next);
        execute.mutate(next);
    };
    const plan = useMutation({
        mutationKey: orpc.imports.plan.mutationKey(),
        // It writes nothing.
        meta: { refresh: false },
        mutationFn: async ({
            signal,
            ...input
        }: Pick<Batch, 'projectId' | 'groupId' | 'paths'> & { signal: AbortSignal }) => {
            const { groupId: _, ...selection } = input;

            for await (const step of await rpc.imports.plan(selection, { signal })) {
                if (step.kind === 'plan') {
                    return { ...input, plan: step.plan, imported: step.imported };
                }
                if (!signal.aborted) {
                    setPlanning({ progress: step });
                }
            }
            throw new Error('batch.stopped');
        },
        onSuccess: (from, { signal }) => {
            const { files, skipped, refused } = from.plan;

            if (signal.aborted) {
                return;
            }
            setPlanning(undefined);
            if (refused !== undefined) {
                setRefusal(refused);
            } else if (files.length + skipped.length === 0) {
                setRefusal({ kind: 'nothing' });
            } else if (isOne(from)) {
                start(from, files);
            } else {
                setBatch(from);
            }
        },
        onError: (error, { signal }) => {
            if (!signal.aborted) {
                setPlanning(undefined);
                setRefusal({ kind: 'failed', code: errorCode(error) });
            }
        }
    });
    // One that ended without a summary is over too.
    const running = run !== undefined && !run.ended && execute.isPending;

    // Nobody waits for the plan of a page that is gone.
    useEffect(
        () => () => {
            planned.current?.abort();
        },
        []
    );
    const canceling = running && !cancel.isError && cancel.variables?.id === run.id;

    const choose = useMutation(orpc.folders.choose.mutationOptions({ meta: { refresh: false } }));
    const forget = () => {
        planned.current?.abort();
        setPlanning(undefined);
        setBatch(undefined);
        setRefusal(undefined);
        setRun(undefined);
    };
    const planPaths = (paths: string[], groupId?: string) => {
        planned.current = new AbortController();
        setPlanning({});
        plan.mutate({ projectId, groupId, paths, signal: planned.current.signal });
    };

    return {
        /** Takes files and folders. Ignored while a file is read or a batch runs. */
        receive: (files: readonly File[], folders: readonly File[], groupId?: string) => {
            const chosen = [...files, ...folders];
            const [file] = files;

            if (add.isPending || running || chosen.length === 0) {
                return;
            }
            forget();
            const paths = chosen.map(pathOf);
            const nowhere = chosen[paths.indexOf('')];
            const refused =
                refusalOf(files, folders.length) ??
                (nowhere === undefined
                    ? undefined
                    : { kind: 'unreadable' as const, file: nowhere.name });

            setRefusal(refused);
            if (refused !== undefined) {
                return;
            }
            if (chosen.length > 1 || file === undefined || /\.zip$/i.test(file.name)) {
                planPaths(paths, groupId);

                return;
            }
            setName(file.name);
            add.mutate(
                { projectId, groupId, path: paths[0] ?? '' },
                {
                    onError: error => {
                        setRefusal(failureOf(errorCode(error), file.name));
                    }
                }
            );
        },
        /** Asks for a folder in the system dialog, because the file picker takes none. */
        chooseFolder: (groupId?: string) => {
            if (add.isPending || running || choose.isPending) {
                return;
            }
            choose.mutate(undefined, {
                onSuccess: ({ path }) => {
                    if (path !== null) {
                        forget();
                        planPaths([path], groupId);
                    }
                },
                onError: error => {
                    setRefusal({ kind: 'failed', code: errorCode(error) });
                }
            });
        },
        choosing: choose.isPending,
        /** The name of the single file that is read now. */
        reading: add.isPending ? name : undefined,
        planning,
        batch,
        run,
        start: (files: readonly BatchFile[]) => {
            if (batch !== undefined && !running) {
                start(batch, files);
            }
        },
        /** Main ends the file that it works on first. */
        cancel: () => {
            if (running && !canceling) {
                cancel.mutate({ id: run.id });
            }
        },
        canceling,
        refusal,
        clearRefusal: () => {
            setRefusal(undefined);
        },
        /** Forgets the last selection, and stops the plan of one that is still read. */
        reset: () => {
            planned.current?.abort();
            setPlanning(undefined);
            setRefusal(undefined);
            setBatch(undefined);
            if (!running) {
                setRun(undefined);
            }
        }
    };
}

/** A selection of one file has nothing to choose from. */
const isOne = ({ plan: { files, skipped } }: Batch) => files.length === 1 && skipped.length === 0;

function failureOf(code: string, file: string): Refusal {
    switch (code) {
        case 'source.format': {
            return { kind: 'format', file };
        }
        case 'source.unreadable': {
            return { kind: 'unreadable', file };
        }
        case 'source.noJapanese': {
            return { kind: 'noJapanese', file };
        }
        case 'source.tooLong': {
            return { kind: 'tooLong', file };
        }
        case 'source.fileTooLarge': {
            return { kind: 'fileTooLarge', file };
        }
        default: {
            return { kind: 'failed', code };
        }
    }
}
