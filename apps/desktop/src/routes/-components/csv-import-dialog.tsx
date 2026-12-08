import { useState, type ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { FilePicker } from '@/components/file-picker';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Select } from '@/components/ui/select';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeaderCell,
    TableRow
} from '@/components/ui/table';
import { csvFile } from '@/fake/imports';
import { textLang } from '@/lib/lang';
import { useDialogRound } from '@/lib/use-opening';

type Step = 'choose' | 'map' | 'preview' | 'done';
type Target = 'word' | 'reading' | 'translation' | 'note' | 'known' | 'wordLists' | 'ignore';

const targets: Target[] = [
    'word',
    'reading',
    'translation',
    'note',
    'known',
    'wordLists',
    'ignore'
];

// A stable ref, so it runs when the step mounts and not on every render after.
const focusFirstControl = (element: HTMLElement | null) => {
    element?.querySelector('button')?.focus();
};

/**
 * Import words from a CSV file: a file, the column mapping, a preview and the result. It only
 * adds words and marks them Known.
 * shortcut: every step shows the fixture file, until the CSV feature reads and imports one in main.
 */

export function CsvImportDialog(props: { open: boolean; onClose: () => void }) {
    const [round, onClosed] = useDialogRound(props.open);

    return <CsvImport key={round} {...props} onClosed={onClosed} />;
}

function CsvImport({
    open,
    onClose,
    onClosed
}: {
    open: boolean;
    onClose: () => void;
    onClosed: () => void;
}) {
    const { t } = useTranslation();
    const [step, setStep] = useState<Step>('choose');
    // shortcut: the chosen file names the import; its columns are the fixture's, until main reads it.
    const [fileName, setFileName] = useState(csvFile.name);
    const [mapping, setMapping] = useState<Record<string, Target>>(() =>
        Object.fromEntries(csvFile.columns.map(column => [column.name, column.target]))
    );
    const [markKnown, setMarkKnown] = useState(true);
    const [overwrite, setOverwrite] = useState(false);
    const [promote, setPromote] = useState<ReadonlySet<string>>(new Set());
    const hasWord = Object.values(mapping).includes('word');
    const { preview } = csvFile;
    const close = onClose;
    const titles: Record<Step, ReactNode> = {
        choose: t('csvImport.title'),
        // The file name is the learner's, in its own language.
        map: (
            <Trans
                i18nKey="csvImport.mapTitle"
                values={{ file: fileName }}
                components={{ file: <span lang={textLang(fileName)} /> }}
            />
        ),
        preview: t('csvImport.previewTitle', { count: preview.rows }),
        done: t('csvImport.doneTitle')
    };

    return (
        <Dialog open={open} onClose={close} onClosed={onClosed} title={titles[step]} width="lg">
            {step === 'choose' ? (
                <>
                    <EmptyState
                        variant="drop"
                        heading={t('csvImport.drop')}
                        description={t('csvImport.limit')}
                        action={
                            <FilePicker
                                label={t('csvImport.choose')}
                                accept=".csv,.tsv,.txt"
                                onPick={([file]) => {
                                    setFileName(file?.name ?? csvFile.name);
                                    setStep('map');
                                }}
                                size="sm"
                            >
                                {t('csvImport.choose')}
                            </FilePicker>
                        }
                    />
                    <p className="text-[13px] text-muted">{t('csvImport.about')}</p>
                    <DialogActions>
                        <Button onClick={close}>{t('csvImport.cancel')}</Button>
                    </DialogActions>
                </>
            ) : null}
            {step === 'map' ? (
                <>
                    <p className="text-[13px] text-muted">{t('csvImport.separator')}</p>
                    {/* The button that opened this step is gone, after a pick or Back, so focus starts on the first mapping. */}
                    <div ref={focusFirstControl}>
                        <Table density="compact">
                            <TableHead>
                                <TableRow>
                                    <TableHeaderCell>{t('csvImport.column')}</TableHeaderCell>
                                    <TableHeaderCell>{t('csvImport.sample')}</TableHeaderCell>
                                    <TableHeaderCell>{t('csvImport.goesTo')}</TableHeaderCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {csvFile.columns.map(column => (
                                    <TableRow key={column.name}>
                                        <TableCell className="font-mono text-[13px]">
                                            {column.name}
                                        </TableCell>
                                        <TableCell lang={textLang(column.sample)}>
                                            {column.sample}
                                        </TableCell>
                                        <TableCell>
                                            <Select
                                                size="sm"
                                                aria-label={t('csvImport.targetOf', {
                                                    column: column.name
                                                })}
                                                items={targets.map(target => ({
                                                    value: target,
                                                    label: t(`csvImport.targets.${target}`)
                                                }))}
                                                value={mapping[column.name] ?? 'ignore'}
                                                onValueChange={value => {
                                                    if (value !== null) {
                                                        setMapping(current => ({
                                                            ...current,
                                                            [column.name]: value
                                                        }));
                                                    }
                                                }}
                                            />
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                    <p className="text-[13px] text-muted">{t('csvImport.mapHint')}</p>
                    <label className="flex items-center gap-2 text-[13px]">
                        <Checkbox checked={markKnown} onCheckedChange={setMarkKnown} />
                        {t('csvImport.markKnown')}
                    </label>
                    <label className="flex items-center gap-2 text-[13px]">
                        <Checkbox checked={overwrite} onCheckedChange={setOverwrite} />
                        {t('csvImport.overwrite')}
                    </label>
                    {hasWord ? null : <Banner tone="error">{t('csvImport.noWord')}</Banner>}
                    <DialogActions>
                        <Button onClick={close}>{t('csvImport.cancel')}</Button>
                        <Button
                            variant="primary"
                            disabled={!hasWord}
                            onClick={() => {
                                setStep('preview');
                            }}
                        >
                            {t('csvImport.preview')}
                        </Button>
                    </DialogActions>
                </>
            ) : null}
            {step === 'preview' ? (
                <>
                    <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1 text-[13px]">
                        {(
                            [
                                ['newWords', preview.newWords],
                                ['existing', preview.existing],
                                ['becomeKnown', markKnown ? preview.becomeKnown : 0],
                                ['translations', overwrite ? preview.translations : 0],
                                ['skipped', preview.skipped.length]
                            ] as const
                        ).map(([key, value]) => (
                            <div key={key} className="contents">
                                <dt>{t(`csvImport.counts.${key}`)}</dt>
                                <dd className="text-right tabular-nums">
                                    {t('csvImport.number', { value })}
                                </dd>
                            </div>
                        ))}
                    </dl>
                    <fieldset className="flex flex-col gap-1.5">
                        <legend className="mb-1.5 text-[13px] font-medium text-heading">
                            {t('csvImport.unrecognized')}
                        </legend>
                        {preview.unrecognized.map(text => (
                            <label key={text} className="flex items-center gap-2">
                                <Checkbox
                                    checked={promote.has(text)}
                                    onCheckedChange={checked => {
                                        setPromote(current => {
                                            const next = new Set(current);

                                            if (checked) {
                                                next.add(text);
                                            } else {
                                                next.delete(text);
                                            }

                                            return next;
                                        });
                                    }}
                                />
                                <span lang="ja">{text}</span>
                            </label>
                        ))}
                    </fieldset>
                    <p className="text-[13px] text-muted">
                        <Trans
                            i18nKey="csvImport.skippedRows"
                            components={{
                                rows: (
                                    // A data list: the mark between rows is drawn, not catalog text.
                                    <span lang="ja" className="[&>span+span]:before:content-['、']">
                                        {preview.skipped.map(row => (
                                            <span key={row}>{row}</span>
                                        ))}
                                    </span>
                                )
                            }}
                        />
                    </p>
                    <Banner tone="info">{t('csvImport.snapshot')}</Banner>
                    <DialogActions>
                        <Button
                            className="mr-auto"
                            onClick={() => {
                                setStep('map');
                            }}
                        >
                            {t('csvImport.back')}
                        </Button>
                        <Button onClick={close}>{t('csvImport.cancel')}</Button>
                        <Button
                            variant="primary"
                            onClick={() => {
                                setStep('done');
                            }}
                        >
                            {t('csvImport.import', {
                                count: preview.newWords + preview.existing + promote.size
                            })}
                        </Button>
                    </DialogActions>
                </>
            ) : null}
            {step === 'done' ? (
                <>
                    <ul className="flex flex-col gap-1">
                        <li>{t('csvImport.added', { count: preview.newWords + promote.size })}</li>
                        <li>
                            {t('csvImport.markedKnown', {
                                count: markKnown ? preview.becomeKnown : 0
                            })}
                        </li>
                        <li>{t('csvImport.skippedCount', { count: preview.skipped.length })}</li>
                    </ul>
                    <DialogActions>
                        <Button variant="primary" onClick={close}>
                            {t('csvImport.close')}
                        </Button>
                    </DialogActions>
                </>
            ) : null}
        </Dialog>
    );
}
