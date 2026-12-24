import { ClipboardPaste, TriangleAlert, Upload } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { FilePicker } from '@/components/ui/file-picker';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Chip } from '@/components/ui/chip';
import { CollapsibleRow } from '@/components/ui/collapsible-row';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { linkClasses } from '@/components/ui/link';
import { Progress } from '@/components/ui/progress';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeaderCell,
    TableRow
} from '@/components/ui/table';
import {
    groupDrop,
    importPreview,
    skippedFiles,
    type ImportFile,
    type ImportGroup
} from '@/fake/add-source';
import { droppedFiles } from '@/lib/dropped-files';
import { textLang } from '@/lib/lang';
import { useDialogRound } from '@/lib/use-opening';

import { PasteForm, type PastedSource } from './paste-form';
import { refusalOf, type Refusal } from './refusal';
import type { FileImport } from './use-file-import';

type Step = 'choose' | 'preview' | 'paste' | 'running' | 'summary';

export interface AddSourceDialogProps {
    open: boolean;
    onClose: () => void;
    project: string;
    /** The group of an Import here or a drop on a group row; the Import button has none. */
    group?: string;
    /** Files dropped on a group row, checked against the limits before the preview. */
    files?: readonly File[];
    /** Folders dropped with them, which their own import reads. */
    folders?: number;
    /** Imports files into a stored Project, in place of the fixture files. */
    fileImport?: FileImport;
    /** Saves a pasted text as a Source. The dialog closes once it is done, and says why when it fails. */
    onPaste: (source: PastedSource) => Promise<unknown>;
}

// One time unit of the fake run: a file each.
const tick = 60;

/**
 * Add Sources: a drop zone, the preview of what the files become, the blocking run and its
 * summary, or a pasted text.
 * shortcut: without `fileImport`, every choice of files reads the fixture files and the run steps on a timer, until the Add
 * Source feature reads, tokenizes and commits files in main.
 */
export function AddSourceDialog(props: AddSourceDialogProps) {
    // A new body after each closing fade, so the next opening starts at the drop zone and fades in.
    const [round, onClosed] = useDialogRound(props.open);

    return <AddSource key={round} {...props} onClosed={onClosed} />;
}

// A step that replaces the button just pressed takes focus to its own first control.
const focusOnMount = (element: HTMLElement | null) => {
    element?.focus();
};

const moreId = (group: ImportGroup) => `${group.id}:more`;

function AddSource({
    open,
    onClose,
    onClosed,
    project,
    group,
    files: dropped,
    folders: droppedFolders = 0,
    fileImport,
    onPaste
}: AddSourceDialogProps & { onClosed: () => void }) {
    const { t } = useTranslation();
    // Dropped files that pass the limits go straight to the preview.
    const [checked, setRefusal] = useState(() =>
        dropped === undefined ? undefined : refusalOf(dropped, droppedFolders)
    );
    const [step, setStep] = useState<Step>(() =>
        dropped !== undefined && refusalOf(dropped, droppedFolders) === undefined
            ? 'preview'
            : 'choose'
    );
    const refusal = fileImport === undefined ? checked : fileImport.refusal;
    const reading = fileImport?.reading;
    const [over, setOver] = useState(false);
    const receive = (chosen: readonly File[], folders = 0) => {
        if (fileImport !== undefined) {
            fileImport.receive(chosen, folders);

            return;
        }
        // Text or a link dragged onto the zone carries no files.
        if (chosen.length === 0 && folders === 0) {
            return;
        }
        // A folder is read when it is imported, so only the files beside it are checked here.
        const refused = refusalOf(chosen, folders);

        setRefusal(refused);
        setStep(refused === undefined ? 'preview' : 'choose');
    };
    // Files Already imported or Same file twice start unticked.
    const [unticked, setUnticked] = useState<ReadonlySet<string>>(
        () =>
            new Set(
                importPreview.flatMap(item =>
                    item.files.filter(file => file.warning !== undefined).map(file => file.id)
                )
            )
    );
    const [done, setDone] = useState(0);
    const [pasting, setPasting] = useState(false);
    const groups: ImportGroup[] =
        group === undefined
            ? importPreview
            : [{ id: 'target', name: group, status: 'existing', files: groupDrop, more: 0 }];
    const ids = groups.flatMap(item => [
        ...item.files.map(file => file.id),
        ...(item.more > 0 ? [moreId(item)] : [])
    ]);
    const weight = (id: string) =>
        groups.find(item => moreId(item) === id)?.more ?? (ids.includes(id) ? 1 : 0);
    const total = ids.reduce((sum, id) => sum + weight(id), 0);
    const selected = ids.filter(id => !unticked.has(id)).reduce((sum, id) => sum + weight(id), 0);
    const finished = done >= selected;
    // The listed files the learner ticked: the run names them, and the last one fails.
    const ticked = groups.flatMap(item => item.files).filter(file => !unticked.has(file.id));
    const failedName = ticked.at(-1)?.name;
    const failed = finished && failedName !== undefined ? 1 : 0;
    const skipped = group === undefined ? skippedFiles.length : 0;
    const name = group ?? project;
    const named = { name: <span lang={textLang(name)} /> };
    // The fixture lists a few files, so the run names the ticked ones in turn.
    const runningFile = ticked[done % Math.max(1, ticked.length)];

    useEffect(() => {
        const timer =
            step === 'running'
                ? setInterval(() => {
                      setDone(count => count + 1);
                  }, tick)
                : undefined;

        return () => {
            clearInterval(timer);
        };
    }, [step]);

    if (step === 'running' && finished) {
        setStep('summary');
    }

    const toggle = (id: string, on: boolean) => {
        setUnticked(previous => {
            const next = new Set(previous);

            if (on) {
                next.delete(id);
            } else {
                next.add(id);
            }

            return next;
        });
    };
    const toggleGroup = (item: ImportGroup, on: boolean) => {
        for (const id of [...item.files.map(file => file.id), moreId(item)]) {
            toggle(id, on);
        }
    };
    // A blocking run: Escape cancels it, as its Cancel does.
    const close =
        step === 'running'
            ? () => setStep('summary')
            : // Closing would hide a failure.
              () => {
                  if (!pasting && reading === undefined) {
                      onClose();
                  }
              };
    const titles: Record<Step, ReactNode> = {
        choose: <Trans i18nKey="addSource.title" values={{ name }} components={named} />,
        preview: <Trans i18nKey="addSource.title" values={{ name }} components={named} />,
        paste: (
            <Trans i18nKey="addSource.pasteTitle" values={{ name: project }} components={named} />
        ),
        running: t('addSource.running', { done: Math.min(done + 1, selected), count: selected }),
        summary: t('addSource.summaryTitle', {
            imported: done - failed,
            skipped,
            failed
        })
    };

    return (
        <Dialog
            open={open}
            onClose={close}
            onClosed={onClosed}
            // The run is blocking: only Cancel and Escape stop it.
            dismissible={step !== 'running'}
            closeLabel={
                step === 'running' || pasting || reading !== undefined
                    ? undefined
                    : t('addSource.close')
            }
            title={titles[step]}
            width={step === 'running' || step === 'paste' ? 'md' : 'lg'}
        >
            {step === 'choose' || step === 'preview' ? (
                <>
                    {refusal === undefined ? null : (
                        <RefusalBanner
                            refusal={refusal}
                            onChooseAnother={() => {
                                setRefusal(undefined);
                                fileImport?.clearRefusal();
                            }}
                        />
                    )}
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
                            <div className="flex gap-2">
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
                                {group === undefined ? (
                                    <Button
                                        size="sm"
                                        aria-disabled={reading !== undefined || undefined}
                                        onClick={() => {
                                            if (reading !== undefined) {
                                                return;
                                            }
                                            fileImport?.clearRefusal();
                                            setStep('paste');
                                        }}
                                    >
                                        <ClipboardPaste />
                                        {t('addSource.paste')}
                                    </Button>
                                ) : null}
                            </div>
                        }
                    />
                    {step === 'preview' ? (
                        <>
                            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                                <h3 className="min-w-0 flex-1">
                                    <Trans
                                        i18nKey="addSource.previewHeading"
                                        values={{ name, count: total }}
                                        components={named}
                                    />
                                </h3>
                                <p className="text-sm text-muted">
                                    {group === undefined ? (
                                        t('addSource.selectedUngrouped', { selected, count: total })
                                    ) : (
                                        <Trans
                                            i18nKey="addSource.selectedGroup"
                                            values={{ name, selected, count: total }}
                                            components={named}
                                        />
                                    )}
                                </p>
                            </div>
                            <Table density="compact">
                                <TableHead>
                                    <TableRow>
                                        <TableHeaderCell className="w-10">
                                            <span className="sr-only">
                                                {t('addSource.include')}
                                            </span>
                                        </TableHeaderCell>
                                        <TableHeaderCell>{t('addSource.file')}</TableHeaderCell>
                                        <TableHeaderCell>{t('addSource.format')}</TableHeaderCell>
                                        <TableHeaderCell>
                                            <span className="sr-only">{t('addSource.note')}</span>
                                        </TableHeaderCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {groups.map(item => (
                                        <GroupRows
                                            key={item.id}
                                            item={item}
                                            heading={group === undefined}
                                            unticked={unticked}
                                            onToggle={toggle}
                                            onToggleGroup={toggleGroup}
                                        />
                                    ))}
                                </TableBody>
                            </Table>
                            {skipped === 0 ? null : (
                                <CollapsibleRow
                                    label={t('addSource.skippedLabel', { count: skipped })}
                                    className="rounded-md border border-base px-2 py-1"
                                    summary={
                                        <>
                                            <span className="font-medium text-heading">
                                                {t('addSource.skipped', { count: skipped })}
                                            </span>
                                            <span
                                                aria-hidden
                                                className="ml-auto pr-2 text-sm text-muted"
                                            >
                                                {t('addSource.showReasons')}
                                            </span>
                                        </>
                                    }
                                >
                                    <ul className="flex flex-col gap-1 py-2 pl-9 text-sm">
                                        {skippedFiles.map(file => (
                                            <li key={file.name}>
                                                <FileSentence
                                                    i18nKey={`addSource.reason.${file.reason}`}
                                                    file={file.name}
                                                />
                                            </li>
                                        ))}
                                    </ul>
                                </CollapsibleRow>
                            )}
                        </>
                    ) : null}
                    <output className={reading === undefined ? 'sr-only' : 'text-sm text-muted'}>
                        {reading === undefined ? null : (
                            <FileSentence i18nKey="addSource.readingFile" file={reading} />
                        )}
                    </output>
                    <DialogActions>
                        <Button onClick={onClose} disabled={reading !== undefined}>
                            {t('addSource.cancel')}
                        </Button>
                        {step === 'preview' ? (
                            <Button
                                variant="primary"
                                disabled={selected === 0}
                                onClick={() => {
                                    setDone(0);
                                    setStep('running');
                                }}
                            >
                                {t('addSource.import', { count: selected })}
                            </Button>
                        ) : null}
                    </DialogActions>
                </>
            ) : null}
            {step === 'paste' ? (
                <PasteForm
                    pending={pasting}
                    setPending={setPasting}
                    onPaste={onPaste}
                    onClose={onClose}
                />
            ) : null}
            {step === 'running' ? (
                <>
                    <Progress
                        getAriaValueText={() =>
                            t('addSource.progressValue', { done, count: selected })
                        }
                        aria-label={t('addSource.progress')}
                        value={done}
                        max={Math.max(1, selected)}
                    />
                    <p className="text-sm">
                        {runningFile === undefined ? null : (
                            <FileSentence i18nKey="addSource.current" file={runningFile.name} />
                        )}
                    </p>
                    <DialogActions>
                        <Button ref={focusOnMount} onClick={close}>
                            {t('addSource.cancel')}
                        </Button>
                    </DialogActions>
                </>
            ) : null}
            {step === 'summary' ? (
                <>
                    <ul className="flex flex-col gap-3 text-sm">
                        <li className="flex flex-wrap items-baseline gap-x-3">
                            <span className="text-muted">
                                {t('addSource.imported', { count: done - failed })}
                            </span>
                            <button type="button" className={linkClasses()} onClick={onClose}>
                                {t('addSource.openSources')}
                            </button>
                        </li>
                        {skipped === 0 ? null : (
                            <li>
                                <CollapsibleRow
                                    label={t('addSource.showSkipped')}
                                    summary={
                                        <span className="text-muted">
                                            {t('addSource.skippedCount', { count: skipped })}
                                        </span>
                                    }
                                >
                                    <ul className="flex flex-col gap-1 py-2 pl-9">
                                        {skippedFiles.map(file => (
                                            <li key={file.name}>
                                                <FileSentence
                                                    i18nKey={`addSource.reason.${file.reason}`}
                                                    file={file.name}
                                                />
                                            </li>
                                        ))}
                                    </ul>
                                </CollapsibleRow>
                            </li>
                        )}
                        {failed === 0 ? null : (
                            <li className="flex items-baseline gap-3">
                                <Chip tone="warn">{t('addSource.failed', { count: failed })}</Chip>
                                <span>
                                    <FileSentence
                                        i18nKey="addSource.unreadable"
                                        file={failedName ?? ''}
                                    />
                                </span>
                            </li>
                        )}
                    </ul>
                    <DialogActions>
                        <Button ref={focusOnMount} variant="primary" onClick={onClose}>
                            {t('addSource.close')}
                        </Button>
                    </DialogActions>
                </>
            ) : null}
        </Dialog>
    );
}

function GroupRows({
    item,
    heading,
    unticked,
    onToggle,
    onToggleGroup
}: {
    item: ImportGroup;
    /** A drop on a group row lists its files without the group's own row. */
    heading: boolean;
    unticked: ReadonlySet<string>;
    onToggle: (id: string, on: boolean) => void;
    onToggleGroup: (item: ImportGroup, on: boolean) => void;
}) {
    const { t } = useTranslation();
    const ids = [...item.files.map(file => file.id), ...(item.more > 0 ? [moreId(item)] : [])];
    const on = ids.filter(id => !unticked.has(id)).length;
    const label = item.name ?? t('addSource.ungrouped');

    return (
        <>
            {heading ? (
                <TableRow variant="group">
                    <TableCell>
                        <Checkbox
                            aria-label={t('addSource.selectGroup', { group: label })}
                            checked={on === ids.length}
                            indeterminate={on > 0 && on < ids.length}
                            onCheckedChange={checked => {
                                onToggleGroup(item, checked);
                            }}
                        />
                    </TableCell>
                    <TableCell colSpan={3}>
                        <span lang={textLang(label)}>{label}</span>{' '}
                        {item.status === 'ungrouped' ? null : (
                            <span className="font-normal text-muted">
                                {t(`addSource.groupStatus.${item.status}`)}
                            </span>
                        )}
                    </TableCell>
                </TableRow>
            ) : null}
            {item.files.map(file => (
                <FileRow
                    key={file.id}
                    file={file}
                    checked={!unticked.has(file.id)}
                    onToggle={onToggle}
                />
            ))}
            {item.more > 0 ? (
                <TableRow>
                    <TableCell />
                    <TableCell colSpan={3} className="text-muted">
                        {t('addSource.more', { count: item.more })}
                    </TableCell>
                </TableRow>
            ) : null}
        </>
    );
}

function FileRow({
    file,
    checked,
    onToggle
}: {
    file: ImportFile;
    checked: boolean;
    onToggle: (id: string, on: boolean) => void;
}) {
    const { t } = useTranslation();

    return (
        <TableRow>
            <TableCell>
                <Checkbox
                    aria-label={file.name}
                    checked={checked}
                    onCheckedChange={value => {
                        onToggle(file.id, value);
                    }}
                />
            </TableCell>
            <TableCell lang={textLang(file.name)} className={checked ? undefined : 'text-muted'}>
                {file.name}
            </TableCell>
            <TableCell>{t(`addSource.formatName.${file.format}`)}</TableCell>
            <TableCell className="text-right">
                {file.warning === undefined ? (
                    file.folder === undefined ? null : (
                        <span lang={textLang(file.folder)} className="text-muted">
                            {file.folder}
                        </span>
                    )
                ) : (
                    <Chip tone="warn">
                        <TriangleAlert aria-hidden />
                        {t(`addSource.warning.${file.warning}`)}
                    </Chip>
                )}
            </TableCell>
        </TableRow>
    );
}

/** A sentence about a file, its name in the file's own language. */
function FileSentence({
    i18nKey,
    file
}: {
    i18nKey:
        | 'addSource.reason.format'
        | 'addSource.reason.empty'
        | 'addSource.current'
        | 'addSource.readingFile'
        | 'addSource.unreadable';
    file: string;
}) {
    return (
        <Trans
            i18nKey={i18nKey}
            values={{ file }}
            components={{ file: <span lang={textLang(file)} /> }}
        />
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
