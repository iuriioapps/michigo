import { useQuery } from '@tanstack/react-query';
import { TriangleAlert } from 'lucide-react';
import { memo, useCallback, useId, useMemo, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Chip } from '@/components/ui/chip';
import { CollapsibleRow } from '@/components/ui/collapsible-row';
import { DialogActions } from '@/components/ui/dialog';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeaderCell,
    TableRow
} from '@/components/ui/table';
import { textLang } from '@/lib/lang';
import { orpc } from '@/lib/rpc';
import { cn } from '@/lib/utils';

import { FileSentence } from './file-sentence';
import { formatKey } from './source-format';
import type { Batch, BatchFile } from './use-import';

/** The rows that a list shows at first, and that each press of its button adds. A batch can hold 2,000 files. */
const page = 100;

const focusOnMount = (element: HTMLElement | null) => {
    element?.focus();
};

type Warning = 'alreadyImported' | 'sameFile';

/** What a batch becomes. The learner ticks the files to import. */
export function ImportPreview({
    batch,
    name,
    intoGroup,
    onImport,
    onCancel
}: {
    batch: Batch;
    /** The Project, or the group that takes every file. */
    name: string;
    intoGroup: boolean;
    onImport: (files: readonly BatchFile[]) => void;
    onCancel: () => void;
}) {
    const { t } = useTranslation();
    const { projectId } = batch;
    const { files, skipped } = batch.plan;
    const stored = useQuery(orpc.groups.list.queryOptions({ input: { projectId } }));
    const warnings = useMemo(() => warningsOf(batch), [batch]);
    const [unticked, setUnticked] = useState<ReadonlySet<string>>(() => new Set(warnings.keys()));
    const chosen = files.filter(({ id }) => !unticked.has(id));
    const named = { name: <span lang={textLang(name)} /> };
    const none = files.length === 0;
    // Stable, so that a tick renders one row and not all of them.
    const toggle = useCallback((ids: readonly string[], on: boolean) => {
        setUnticked(previous => {
            const next = new Set(previous);

            for (const id of ids) {
                if (on) {
                    next.delete(id);
                } else {
                    next.add(id);
                }
            }

            return next;
        });
    }, []);
    const groups = useMemo(() => groupsOf(files, intoGroup), [files, intoGroup]);
    const [limit, setLimit] = useState(page);
    const rows = firstOf(groups, limit);
    const more = files.length - rows.reduce((sum, { shown }) => sum + shown.length, 0);
    // The first file that the button added, because the button can go.
    const [added, setAdded] = useState<string>();
    const counts = { selected: chosen.length, count: files.length };

    return (
        <>
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                <h3 className="min-w-0 flex-1">
                    {none ? (
                        t('addSource.noneUsable')
                    ) : (
                        <Trans
                            i18nKey="addSource.previewHeading"
                            values={{ name, count: files.length }}
                            components={named}
                        />
                    )}
                </h3>
                <p className="text-sm text-muted">
                    {none ? null : intoGroup ? (
                        <Trans
                            i18nKey="addSource.selectedGroup"
                            values={{ name, ...counts }}
                            components={named}
                        />
                    ) : (
                        t('addSource.selected', counts)
                    )}
                </p>
            </div>
            {none ? null : (
                <Table density="compact">
                    <TableHead>
                        <TableRow>
                            <TableHeaderCell className="w-10">
                                <span className="sr-only">{t('addSource.include')}</span>
                            </TableHeaderCell>
                            <TableHeaderCell>{t('addSource.file')}</TableHeaderCell>
                            <TableHeaderCell>{t('addSource.format')}</TableHeaderCell>
                            <TableHeaderCell>
                                <span className="sr-only">{t('addSource.note')}</span>
                            </TableHeaderCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {rows.map(group => (
                            <GroupRows
                                key={group.name ?? ''}
                                {...group}
                                added={added}
                                heading={!intoGroup}
                                isStored={
                                    stored.data?.some(item => item.name === group.name) === true
                                }
                                warnings={warnings}
                                unticked={unticked}
                                onToggle={toggle}
                            />
                        ))}
                        {more === 0 ? null : (
                            <TableRow>
                                <TableCell />
                                <TableCell colSpan={3}>
                                    <Button
                                        size="sm"
                                        onClick={() => {
                                            const seen = new Set(
                                                rows.flatMap(({ shown }) => shown)
                                            );

                                            setAdded(
                                                groups
                                                    .flatMap(group => group.files)
                                                    .find(file => !seen.has(file))?.id
                                            );
                                            setLimit(limit + page);
                                        }}
                                    >
                                        {t('addSource.more', { count: more })}
                                    </Button>
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            )}
            {skipped.length === 0 ? null : (
                <CollapsibleRow
                    label={t('addSource.skippedLabel', { count: skipped.length })}
                    className="rounded-md border border-base px-2 py-1"
                    summary={
                        <>
                            <span className="font-medium text-heading">
                                {t('addSource.skipped', { count: skipped.length })}
                            </span>
                            <span aria-hidden className="ml-auto pr-2 text-sm text-muted">
                                {t('addSource.showReasons')}
                            </span>
                        </>
                    }
                >
                    <SkippedFiles skipped={skipped} />
                </CollapsibleRow>
            )}
            <DialogActions>
                <Button onClick={onCancel}>{t('addSource.cancel')}</Button>
                {none ? null : (
                    <Button
                        variant="primary"
                        disabled={chosen.length === 0}
                        onClick={() => {
                            onImport(chosen);
                        }}
                    >
                        {t('addSource.import', { count: chosen.length })}
                    </Button>
                )}
            </DialogActions>
        </>
    );
}

/** The files that Michigo leaves out, each with its reason. */
export function SkippedFiles({ skipped }: { skipped: Batch['plan']['skipped'] }) {
    const { t } = useTranslation();
    const [limit, setLimit] = useState(page);
    const more = skipped.length - limit;

    return (
        <div className="py-2 pl-9">
            <ul className="flex flex-col gap-1 text-sm">
                {skipped.slice(0, limit).map(({ path, reason }, index) => (
                    // oxlint-disable-next-line react/no-array-index-key -- two chosen folders can have the same name, and the list only grows.
                    <li key={`${index}:${path}`} className="wrap-anywhere">
                        <FileSentence i18nKey={`addSource.reason.${reason}`} file={path} />
                    </li>
                ))}
            </ul>
            {more > 0 ? (
                <Button
                    size="sm"
                    className="mt-2"
                    onClick={() => {
                        setLimit(limit + page);
                    }}
                >
                    {t('addSource.more', { count: more })}
                </Button>
            ) : null}
        </div>
    );
}

/** The bytes are in the Project, or come twice in the batch. */
function warningsOf({ plan, imported }: Batch): Map<string, Warning> {
    const stored = new Set(imported);
    const seen = new Set<string>();
    const warnings = new Map<string, Warning>();

    for (const { id, hash } of plan.files) {
        if (stored.has(hash)) {
            warnings.set(id, 'alreadyImported');
        } else if (seen.has(hash)) {
            warnings.set(id, 'sameFile');
        }
        seen.add(hash);
    }

    return warnings;
}

/** In the order of the plan, with the files of no group at the end. */
function groupsOf(files: readonly BatchFile[], together: boolean) {
    const groups = new Map<string | undefined, BatchFile[]>();

    for (const file of files) {
        const group = together ? undefined : file.group;
        const members = groups.get(group);

        if (members === undefined) {
            groups.set(group, [file]);
        } else {
            members.push(file);
        }
    }

    return [...groups]
        .map(([name, members]) => ({ name, files: members }))
        .toSorted((a, b) => Number(a.name === undefined) - Number(b.name === undefined));
}

/** The groups that fit into `limit` rows, a group with its own row, and the files of them to show. */
function firstOf(groups: ReturnType<typeof groupsOf>, limit: number) {
    let left = limit;

    return groups.flatMap(group => {
        const shown = group.files.slice(0, Math.max(0, left - 1));
        left -= shown.length + 1;

        return shown.length === 0 ? [] : [{ ...group, shown }];
    });
}

/** The folders of a file that its place in the Project does not show. */
function folderOf({ path, group }: BatchFile, heading: boolean): string {
    const folders = path.split('/').slice(0, -1);

    if (heading) {
        // Without a group it is a file of the root, and the name of the root helps nobody.
        return group === undefined ? '' : folders.slice(folders.indexOf(group) + 1).join('/');
    }

    return folders.join('/');
}

function GroupRows({
    name,
    files,
    shown,
    added,
    heading,
    isStored,
    warnings,
    unticked,
    onToggle
}: {
    /** Without one, the files stay Ungrouped. */
    name: string | undefined;
    files: readonly BatchFile[];
    /** Those of the files that have a row. */
    shown: readonly BatchFile[];
    /** The file that takes the focus when its row comes. */
    added: string | undefined;
    /** An import into a group lists its files without the group's own row. */
    heading: boolean;
    /** The Project has a group with this name. */
    isStored: boolean;
    warnings: ReadonlyMap<string, Warning>;
    unticked: ReadonlySet<string>;
    onToggle: (ids: readonly string[], on: boolean) => void;
}) {
    const { t } = useTranslation();
    const ticked = files.filter(({ id }) => !unticked.has(id)).length;
    const label = name ?? t('addSource.ungrouped');

    return (
        <>
            {heading ? (
                <TableRow variant="group">
                    <TableCell>
                        <Checkbox
                            aria-label={t('addSource.selectGroup', { group: label })}
                            checked={ticked === files.length}
                            indeterminate={ticked > 0 && ticked < files.length}
                            onCheckedChange={checked => {
                                onToggle(
                                    files.map(({ id }) => id),
                                    checked
                                );
                            }}
                        />
                    </TableCell>
                    <TableCell colSpan={3} className="wrap-anywhere">
                        <span lang={textLang(label)}>{label}</span>{' '}
                        {name === undefined ? null : (
                            <span className="font-normal text-muted">
                                {t(`addSource.groupStatus.${isStored ? 'existing' : 'new'}`)}
                            </span>
                        )}
                    </TableCell>
                </TableRow>
            ) : null}
            {shown.map(file => (
                <FileRow
                    key={file.id}
                    file={file}
                    folder={folderOf(file, heading)}
                    warning={warnings.get(file.id)}
                    checked={!unticked.has(file.id)}
                    focus={file.id === added}
                    onToggle={onToggle}
                />
            ))}
        </>
    );
}

const FileRow = memo(function FileRow({
    file,
    folder,
    warning,
    checked,
    focus,
    onToggle
}: {
    file: BatchFile;
    folder: string;
    warning: Warning | undefined;
    checked: boolean;
    focus: boolean;
    onToggle: (ids: readonly string[], on: boolean) => void;
}) {
    const { t } = useTranslation();
    const noteId = useId();

    return (
        <TableRow>
            <TableCell>
                <Checkbox
                    ref={focus ? focusOnMount : undefined}
                    lang={textLang(file.title)}
                    aria-label={file.title}
                    aria-describedby={warning === undefined ? undefined : noteId}
                    checked={checked}
                    onCheckedChange={value => {
                        onToggle([file.id], value);
                    }}
                />
            </TableCell>
            <TableCell
                lang={textLang(file.title)}
                className={cn('wrap-anywhere', !checked && 'text-muted')}
            >
                {file.title}
            </TableCell>
            <TableCell>
                {t(`sources.format.${formatKey({ format: file.format, fileName: file.path })}`)}
            </TableCell>
            <TableCell className="text-right">
                {folder === '' ? null : (
                    <span lang={textLang(folder)} className="wrap-anywhere text-muted">
                        {folder}
                    </span>
                )}{' '}
                {warning === undefined ? null : (
                    <Chip tone="warn" id={noteId}>
                        <TriangleAlert aria-hidden />
                        {t(`addSource.warning.${warning}`)}
                    </Chip>
                )}
            </TableCell>
        </TableRow>
    );
});
