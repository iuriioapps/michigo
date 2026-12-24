import { ClipboardPaste, Upload } from 'lucide-react';
import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { FilePicker } from '@/components/ui/file-picker';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { droppedFiles } from '@/lib/dropped-files';
import { textLang } from '@/lib/lang';
import { useDialogRound } from '@/lib/use-opening';

import { FileSentence } from './file-sentence';
import { PasteForm, type PastedSource } from './paste-form';
import type { Refusal } from './refusal';
import type { FileImport } from './use-file-import';

export interface AddSourceDialogProps {
    open: boolean;
    onClose: () => void;
    project: string;
    /** The group of an Import here or a drop on a group row; the Import button has none. */
    group?: { readonly id: string; readonly name: string };
    /** The import of the page, which a drop on the page starts too. */
    fileImport: FileImport;
    /** Saves a pasted text as a Source. The dialog closes once it is done, and says why when it fails. */
    onPaste: (source: PastedSource) => Promise<unknown>;
}

/**
 * Add Sources: a drop zone, or a pasted text.
 * shortcut: one file at a time, until the preview shows a real batch (#176).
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
    fileImport: { reading, refusal, receive, clearRefusal },
    onPaste
}: AddSourceDialogProps & { onClosed: () => void }) {
    const { t } = useTranslation();
    const [paste, setPaste] = useState(false);
    const [pasting, setPasting] = useState(false);
    const [over, setOver] = useState(false);
    const name = group?.name ?? project;
    const named = { name: <span lang={textLang(name)} /> };
    const close = () => {
        // Closing would hide a failure.
        if (!pasting && reading === undefined) {
            onClose();
        }
    };
    return (
        <Dialog
            open={open}
            onClose={close}
            onClosed={onClosed}
            closeLabel={pasting || reading !== undefined ? undefined : t('addSource.close')}
            title={
                <Trans
                    i18nKey={paste ? 'addSource.pasteTitle' : 'addSource.title'}
                    values={{ name: paste ? project : name }}
                    components={named}
                />
            }
            width={paste ? 'md' : 'lg'}
        >
            {paste || refusal === undefined ? null : (
                <RefusalBanner refusal={refusal} onChooseAnother={clearRefusal} />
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

                            receive(files, folders, group?.id);
                        }}
                        heading={t('addSource.drop')}
                        description={t('addSource.formats')}
                        action={
                            <div className="flex gap-2">
                                <FilePicker
                                    label={t('addSource.choose')}
                                    multiple
                                    busy={reading !== undefined}
                                    accept=".srt,.ass,.ssa,.vtt,.lrc,.txt,.zip"
                                    onPick={files => {
                                        receive(files, 0, group?.id);
                                    }}
                                    size="sm"
                                >
                                    <Upload />
                                    {t('addSource.choose')}
                                </FilePicker>
                                {group === undefined ? (
                                    <Button
                                        size="sm"
                                        aria-disabled={reading !== undefined || undefined}
                                        onClick={() => {
                                            if (reading !== undefined) {
                                                return;
                                            }
                                            clearRefusal();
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
                    <output className={reading === undefined ? 'sr-only' : 'text-sm text-muted'}>
                        {reading === undefined ? null : (
                            <FileSentence i18nKey="addSource.readingFile" file={reading} />
                        )}
                    </output>
                    <DialogActions>
                        <Button onClick={close} disabled={reading !== undefined}>
                            {t('addSource.cancel')}
                        </Button>
                    </DialogActions>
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
