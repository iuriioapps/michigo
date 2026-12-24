import { ClipboardPaste, FolderOpen, Upload } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { FilePicker } from '@/components/ui/file-picker';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Progress } from '@/components/ui/progress';
import { droppedFiles } from '@/lib/dropped-files';
import { textLang } from '@/lib/lang';
import { useDialogRound } from '@/lib/use-opening';

import { FileSentence } from './file-sentence';
import { ImportPreview } from './import-preview';
import { countsOf, ImportProgress, ImportSummary } from './import-run';
import { PasteForm, type PastedSource } from './paste-form';
import type { Refusal } from './refusal';
import type { Import } from './use-import';

export interface AddSourceDialogProps {
    open: boolean;
    onClose: () => void;
    project: string;
    /** The group of an Import here or a drop on a group row; the Import button has none. */
    group?: { readonly id: string; readonly name: string };
    /** The import of the page, which a drop on the page starts too. */
    batch: Import;
    /** Saves a pasted text as a Source. The dialog closes once it is done, and says why when it fails. */
    onPaste: (source: PastedSource) => Promise<unknown>;
}

/**
 * Add Sources: a drop zone, the preview of what the files become, the blocking run and its
 * summary, or a pasted text.
 */
export function AddSourceDialog(props: AddSourceDialogProps) {
    // A new body after each closing fade, so the next opening starts at the drop zone and fades in.
    const [round, onClosed] = useDialogRound(props.open);

    return <AddSource key={round} {...props} onClosed={onClosed} />;
}

function AddSource({
    open,
    onClose,
    onClosed,
    project,
    group,
    batch: { batch, planning, reading, refusal, run, canceling, choosing, ...on },
    onPaste
}: AddSourceDialogProps & { onClosed: () => void }) {
    const { t } = useTranslation();
    const [paste, setPaste] = useState(false);
    const [pasting, setPasting] = useState(false);
    const [over, setOver] = useState(false);
    const running = run !== undefined && !run.ended;
    const name = group?.name ?? project;
    const named = { name: <span lang={textLang(name)} /> };
    const receive = (files: readonly File[], folders: readonly File[] = []) => {
        on.receive(files, folders, group?.id);
    };
    const close = () => {
        if (running) {
            on.cancel();
        } else if (!pasting && reading === undefined) {
            // While one of those two runs, a close would hide its failure. A plan just stops.
            if (planning !== undefined) {
                on.reset();
            }
            onClose();
        }
    };
    const progress = planning?.progress;
    let title: ReactNode = <Trans i18nKey="addSource.title" values={{ name }} components={named} />;

    if (paste) {
        title = (
            <Trans i18nKey="addSource.pasteTitle" values={{ name: project }} components={named} />
        );
    } else if (running) {
        title = t('addSource.running', {
            done: Math.min(run.results.length + 1, run.files.length),
            count: run.files.length
        });
    } else if (run !== undefined) {
        title = t('addSource.summaryTitle', countsOf(run));
    }

    let said: string | undefined;

    if (planning !== undefined) {
        said = t('addSource.planning');
    } else if (run?.ended === true) {
        said = t('addSource.summaryTitle', countsOf(run));
    } else if (run === undefined && batch !== undefined) {
        const count = batch.plan.files.length;

        said = count === 0 ? t('addSource.noneUsable') : t('addSource.ready', { count });
    }

    return (
        <Dialog
            open={open}
            onClose={close}
            onClosed={onClosed}
            // The run is blocking: only Cancel and Escape stop it.
            dismissible={!running}
            closeLabel={
                running || pasting || reading !== undefined ? undefined : t('addSource.close')
            }
            title={title}
            width={paste || running ? 'md' : 'lg'}
        >
            {paste || refusal === undefined ? null : (
                <RefusalBanner refusal={refusal} onChooseAnother={on.clearRefusal} />
            )}
            {paste ? (
                <PasteForm
                    pending={pasting}
                    setPending={setPasting}
                    onPaste={onPaste}
                    onClose={onClose}
                />
            ) : (
                <>
                    {run === undefined ? (
                        <EmptyState
                            variant="drop"
                            over={over}
                            onDragOver={event => {
                                if (reading !== undefined) {
                                    return;
                                }
                                event.preventDefault();
                                setOver(true);
                            }}
                            onDragLeave={event => {
                                // Moving onto a child of the zone fires dragleave too; only leaving it ends the highlight.
                                const into = event.relatedTarget;

                                if (!(into instanceof Node && event.currentTarget.contains(into))) {
                                    setOver(false);
                                }
                            }}
                            onDrop={event => {
                                event.preventDefault();
                                setOver(false);
                                const { files, folders } = droppedFiles(event.dataTransfer.items);

                                receive(files, folders);
                            }}
                            heading={t('addSource.drop')}
                            description={t('addSource.formats')}
                            action={
                                <div className="flex flex-wrap justify-center gap-2">
                                    <FilePicker
                                        label={t('addSource.choose')}
                                        multiple
                                        busy={reading !== undefined}
                                        accept=".srt,.ass,.ssa,.vtt,.lrc,.txt,.zip"
                                        onPick={files => {
                                            receive(files);
                                        }}
                                        size="sm"
                                    >
                                        <Upload />
                                        {t('addSource.choose')}
                                    </FilePicker>
                                    <Button
                                        size="sm"
                                        aria-disabled={
                                            reading !== undefined || choosing || undefined
                                        }
                                        onClick={() => {
                                            on.chooseFolder(group?.id);
                                        }}
                                    >
                                        <FolderOpen />
                                        {t('addSource.chooseFolder')}
                                    </Button>
                                    {group === undefined ? (
                                        <Button
                                            size="sm"
                                            aria-disabled={reading !== undefined || undefined}
                                            onClick={() => {
                                                if (reading !== undefined) {
                                                    return;
                                                }
                                                on.reset();
                                                setPaste(true);
                                            }}
                                        >
                                            <ClipboardPaste />
                                            {t('addSource.paste')}
                                        </Button>
                                    ) : null}
                                </div>
                            }
                        />
                    ) : running ? (
                        <ImportProgress run={run} canceling={canceling} onCancel={on.cancel} />
                    ) : (
                        <ImportSummary run={run} onClose={onClose} />
                    )}
                    {planning === undefined ? null : (
                        <Progress
                            aria-label={t('addSource.planning')}
                            value={progress === undefined ? null : progress.done}
                            max={Math.max(1, progress?.total ?? 1)}
                        />
                    )}
                    {/* It stays through every step, so a screen reader hears how each one ends. */}
                    <output
                        className={
                            reading === undefined && planning === undefined
                                ? 'sr-only'
                                : 'text-sm text-muted'
                        }
                    >
                        {reading === undefined ? (
                            said
                        ) : (
                            <FileSentence i18nKey="addSource.readingFile" file={reading} />
                        )}
                    </output>
                    {run === undefined ? (
                        batch === undefined ? (
                            <DialogActions>
                                <Button onClick={close} disabled={reading !== undefined}>
                                    {t('addSource.cancel')}
                                </Button>
                            </DialogActions>
                        ) : (
                            <ImportPreview
                                batch={batch}
                                name={name}
                                intoGroup={group !== undefined}
                                onImport={on.start}
                                onCancel={close}
                            />
                        )
                    ) : null}
                </>
            )}
        </Dialog>
    );
}

/** Why the selection was refused; nothing was imported. */
function RefusalBanner({
    refusal,
    onChooseAnother
}: {
    refusal: Refusal;
    onChooseAnother: () => void;
}) {
    const { t } = useTranslation();

    return (
        <Banner
            role="alert"
            tone="error"
            action={
                refusal.kind === 'unreadable' ? (
                    <Button size="sm" onClick={onChooseAnother}>
                        {t('addSource.chooseAnother')}
                    </Button>
                ) : undefined
            }
        >
            {'file' in refusal ? (
                <Trans
                    i18nKey={`addSource.refused.${refusal.kind}`}
                    values={{ file: refusal.file }}
                    components={{ file: <span lang={textLang(refusal.file)} /> }}
                />
            ) : refusal.kind === 'failed' ? (
                t('errors.inline', { code: refusal.code })
            ) : (
                t(`addSource.refused.${refusal.kind}`)
            )}
        </Banner>
    );
}
