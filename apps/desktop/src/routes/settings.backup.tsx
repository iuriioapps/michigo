import { useMutation } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { InstantTime } from '@/components/ui/instant-time';
import { SettingRow, SettingsGroup } from '@/components/patterns/settings-layout';
import { FilePicker } from '@/components/ui/file-picker';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { ConfirmDialog } from '@/components/ui/dialog';
import { NumberStepper } from '@/components/ui/number-stepper';
import { Select } from '@/components/ui/select';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeaderCell,
    TableRow
} from '@/components/ui/table';
import { useToastManager } from '@/components/ui/toast';
import { backupFolder, lastBackup, snapshots, type FakeSnapshot } from '@/fake/reference';
import { folderErrorText } from '@/lib/folder-error';
import { orpc } from '@/lib/rpc';

export const Route = createFileRoute('/settings/backup')({ component: Backup });

type SnapshotEvery = 'day' | 'week';
type BackupEvery = 'off' | 'week' | 'month';

/**
 * Backup: Snapshots of the database beside the data, and zip Backups to a folder.
 * shortcut: Restore and Create only confirm, until the Backup feature runs in main.
 */
function Backup() {
    const { t } = useTranslation();
    const toasts = useToastManager();
    const [snapshotEvery, setSnapshotEvery] = useState<SnapshotEvery>('day');
    const [keepSnapshots, setKeepSnapshots] = useState<number | null>(7);
    const [media, setMedia] = useState(true);
    const [reference, setReference] = useState(false);
    const [backupEvery, setBackupEvery] = useState<BackupEvery>('month');
    const [keepBackups, setKeepBackups] = useState<number | null>(3);
    // shortcut: the chosen folder lives in this page, until the Backup feature stores it.
    const [folder, setFolder] = useState(backupFolder);
    const chooseFolder = useMutation(
        orpc.folders.choose.mutationOptions({
            meta: { refresh: false },
            onSuccess: ({ path }) => {
                // A canceled dialog keeps the folder.
                if (path !== null) {
                    setFolder(path);
                }
            },
            onError: error => {
                toasts.add({
                    title: folderErrorText(t, error),
                    type: 'error'
                });
            }
        })
    );
    const confirm = (title: string) => {
        toasts.add({ title });
    };
    // A Snapshot or a Backup to restore, asked about first: a restore replaces the data.
    const [restoring, setRestoringValue] = useState<FakeSnapshot | 'backup'>('backup');
    // The target stays while the dialog fades, so its title does not change on the way out.
    const [restoreOpen, setRestoreOpen] = useState(false);
    const setRestoring = (target: FakeSnapshot | 'backup') => {
        setRestoringValue(target);
        setRestoreOpen(true);
    };

    return (
        <>
            <SettingsGroup heading={t('settings.backup.snapshots')}>
                <p className="text-sm text-muted">{t('settings.backup.snapshotsNote')}</p>
                <SettingRow
                    label={t('settings.backup.snapshotEvery')}
                    control={
                        <Select<SnapshotEvery>
                            aria-label={t('settings.backup.snapshotEvery')}
                            size="sm"
                            items={(['day', 'week'] as const).map(value => ({
                                value,
                                label: t(`settings.backup.every.${value}`)
                            }))}
                            value={snapshotEvery}
                            onValueChange={value => {
                                if (value !== null) {
                                    setSnapshotEvery(value);
                                }
                            }}
                        />
                    }
                />
                <SettingRow
                    label={t('settings.backup.keep')}
                    control={
                        <NumberStepper
                            label={t('settings.backup.keep')}
                            min={1}
                            max={30}
                            value={keepSnapshots}
                            onValueChange={setKeepSnapshots}
                        />
                    }
                />
                <Table density="compact">
                    <TableHead>
                        <TableRow>
                            <TableHeaderCell>{t('settings.backup.taken')}</TableHeaderCell>
                            <TableHeaderCell>{t('settings.backup.reason')}</TableHeaderCell>
                            <TableHeaderCell>
                                <span className="sr-only">{t('settings.backup.actions')}</span>
                            </TableHeaderCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {snapshots.map(snapshot => (
                            <TableRow key={snapshot.id}>
                                <TableCell>
                                    <InstantTime value={snapshot.at} format="dateTime" />
                                </TableCell>
                                <TableCell className="text-muted">
                                    {t(`settings.backup.reasons.${snapshot.reason}`, {
                                        count: snapshot.files ?? 0
                                    })}
                                </TableCell>
                                <TableCell className="text-right">
                                    <Button
                                        size="sm"
                                        // The time tells the rows apart for a screen reader.
                                        aria-label={t('settings.backup.restoreOf', {
                                            date: Temporal.Instant.fromEpochMilliseconds(
                                                snapshot.at
                                            )
                                        })}
                                        onClick={() => {
                                            setRestoring(snapshot);
                                        }}
                                    >
                                        {t('settings.backup.restore')}
                                    </Button>
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
                <p className="text-sm text-muted">{t('settings.backup.alsoTaken')}</p>
            </SettingsGroup>
            <SettingsGroup heading={t('settings.backup.backup')}>
                <p className="text-sm text-muted">{t('settings.backup.backupNote')}</p>
                <label className="flex items-center gap-2 text-sm">
                    <Checkbox checked={media} onCheckedChange={setMedia} />
                    {t('settings.backup.media')}
                </label>
                <label className="flex items-center gap-2 text-sm">
                    <Checkbox checked={reference} onCheckedChange={setReference} />
                    {t('settings.backup.reference')}
                </label>
                <SettingRow
                    label={t('settings.backup.schedule')}
                    control={
                        <Select<BackupEvery>
                            aria-label={t('settings.backup.schedule')}
                            size="sm"
                            items={(['off', 'week', 'month'] as const).map(value => ({
                                value,
                                label: t(`settings.backup.schedules.${value}`)
                            }))}
                            value={backupEvery}
                            onValueChange={value => {
                                if (value !== null) {
                                    setBackupEvery(value);
                                }
                            }}
                        />
                    }
                />
                <SettingRow
                    label={t('settings.backup.keepBackups')}
                    control={
                        <NumberStepper
                            label={t('settings.backup.keepBackups')}
                            min={1}
                            max={12}
                            value={keepBackups}
                            onValueChange={setKeepBackups}
                        />
                    }
                />
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <code className="font-mono text-sm">{folder}</code>
                    <Button
                        disabled={chooseFolder.isPending}
                        onClick={() => {
                            chooseFolder.mutate(undefined);
                        }}
                    >
                        {t('settings.backup.chooseFolder')}
                    </Button>
                </div>
                <div className="flex gap-2">
                    <Button
                        variant="primary"
                        onClick={() => {
                            confirm(t('settings.backup.creating'));
                        }}
                    >
                        {t('settings.backup.create')}
                    </Button>
                    <FilePicker
                        label={t('settings.backup.restoreFrom')}
                        accept=".zip"
                        onPick={() => {
                            setRestoring('backup');
                        }}
                    >
                        {t('settings.backup.restoreFrom')}
                    </FilePicker>
                </div>
                <p className="text-sm text-muted">
                    {t('settings.backup.last', {
                        date: Temporal.Instant.fromEpochMilliseconds(lastBackup)
                    })}
                </p>
            </SettingsGroup>
            <ConfirmDialog
                open={restoreOpen}
                onClose={() => {
                    setRestoreOpen(false);
                }}
                tone="danger"
                title={
                    restoring === 'backup'
                        ? t('settings.backup.restoreBackupTitle')
                        : t('settings.backup.restoreSnapshotTitle', {
                              date: Temporal.Instant.fromEpochMilliseconds(restoring.at)
                          })
                }
                confirmLabel={t('settings.backup.restore')}
                cancelLabel={t('settings.backup.cancel')}
                // shortcut: only confirms, until the Backup feature restores and restarts.
                onConfirm={() => {
                    setRestoreOpen(false);
                    confirm(t('settings.backup.restoring'));
                }}
            >
                <p>{t('settings.backup.restoreBody')}</p>
            </ConfirmDialog>
        </>
    );
}
