import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useToastManager } from '@/components/ui/toast';
import { errorCode } from '@/lib/error-code';
import { pathOf } from '@/lib/file-path';
import { orpc } from '@/lib/rpc';

import { type Refusal, refusalOf } from './refusal';

export interface FileImport {
    /** Imports the one file of a selection, or says why not. Ignored while another one is read. */
    receive: (files: readonly File[], folders: number, groupId?: string) => void;
    /** The name of the file that is read now. */
    reading: string | undefined;
    refusal: Refusal | undefined;
    clearRefusal: () => void;
}

/**
 * Imports a file into a Project without a preview.
 * shortcut: one file at a time, until the preview shows a real batch (#176).
 */
export function useFileImport(projectId: string, onImported: () => void): FileImport {
    const { t } = useTranslation();
    const toasts = useToastManager();
    const [refusal, setRefusal] = useState<Refusal>();
    const [name, setName] = useState('');
    const add = useMutation(
        orpc.sources.addFile.mutationOptions({
            // Not `onSuccess`, which runs before the lists are read again. Until then another file is ignored.
            onSettled: (_, error) => {
                if (error === null) {
                    toasts.add({ title: t('addSource.added'), type: 'success' });
                    onImported();
                }
            }
        })
    );

    return {
        receive(files, folders, groupId) {
            const [file] = files;

            if (add.isPending || (file === undefined && folders === 0)) {
                return;
            }
            const refused =
                refusalOf(files, folders) ??
                (file === undefined || files.length + folders > 1 || /\.zip$/i.test(file.name)
                    ? { kind: 'several' }
                    : undefined);
            setRefusal(refused);
            if (refused !== undefined || file === undefined) {
                return;
            }
            const path = pathOf(file);
            if (path === '') {
                setRefusal({ kind: 'unreadable', file: file.name });

                return;
            }
            setName(file.name);
            add.mutate(
                { projectId, groupId, path },
                {
                    onError: error => {
                        setRefusal(failureOf(errorCode(error), file.name));
                    }
                }
            );
        },
        reading: add.isPending ? name : undefined,
        refusal,
        clearRefusal() {
            setRefusal(undefined);
        }
    };
}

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
