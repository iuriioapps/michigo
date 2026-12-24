import { Trans, useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { CollapsibleRow } from '@/components/ui/collapsible-row';
import { DialogActions } from '@/components/ui/dialog';
import { linkClasses } from '@/components/ui/link';
import { Progress } from '@/components/ui/progress';
import { textLang } from '@/lib/lang';

import { FileSentence } from './file-sentence';
import { SkippedFiles } from './import-preview';
import type { Import } from './use-import';

type Run = NonNullable<Import['run']>;

// A step that replaces the button just pressed takes focus to its own first control.
const focusOnMount = (element: HTMLElement | null) => {
    element?.focus();
};

/** How many files a run imported, skipped and could not read. */
export function countsOf({ files, results, batch }: Run) {
    const failed = results.filter(({ code }) => code !== undefined).length;

    return {
        imported: results.length - failed,
        skipped: batch.plan.skipped.length,
        failed,
        /** Those that a cancel or a failure left. */
        left: files.length - results.length
    };
}

/** The run that blocks the dialog: only Cancel and Escape stop it. */
export function ImportProgress({
    run: { files, results },
    canceling,
    onCancel
}: {
    run: Run;
    canceling: boolean;
    onCancel: () => void;
}) {
    const { t } = useTranslation();
    const current = files[results.length];
    const done = { done: results.length, count: files.length };

    return (
        <>
            <Progress
                getAriaValueText={() => t('addSource.progressValue', done)}
                aria-label={t('addSource.progress')}
                value={results.length}
                max={files.length}
            />
            <p className="min-h-5 text-sm wrap-anywhere">
                {current === undefined ? null : (
                    <FileSentence i18nKey="addSource.current" file={current.title} />
                )}
            </p>
            <DialogActions>
                {/* Not disabled, so that it keeps the focus. */}
                <Button
                    ref={focusOnMount}
                    aria-disabled={canceling || undefined}
                    // The key that pressed Import can still be down when the focus arrives here.
                    onKeyDown={event => {
                        if (event.repeat) {
                            event.preventDefault();
                        }
                    }}
                    onClick={onCancel}
                >
                    {t(canceling ? 'addSource.canceling' : 'addSource.cancel')}
                </Button>
            </DialogActions>
        </>
    );
}

/** How each file of the run went. */
export function ImportSummary({ run, onClose }: { run: Run; onClose: () => void }) {
    const { t } = useTranslation();
    const { imported, skipped, failed, left } = countsOf(run);
    const byId = new Map(run.files.map(file => [file.id, file]));

    return (
        <>
            <ul className="flex flex-col gap-3 text-sm">
                <li className="flex flex-wrap items-baseline gap-x-3">
                    <span className="text-muted">
                        {t('addSource.imported', { count: imported })}
                    </span>
                    <button type="button" className={linkClasses()} onClick={onClose}>
                        {t('addSource.openSources')}
                    </button>
                </li>
                {left === 0 ? null : <li>{t('addSource.left', { count: left })}</li>}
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
                            <SkippedFiles skipped={run.batch.plan.skipped} />
                        </CollapsibleRow>
                    </li>
                )}
                {failed === 0 ? null : (
                    <li className="flex items-baseline gap-3">
                        <Chip tone="warn">{t('addSource.failed', { count: failed })}</Chip>
                        <ul className="flex min-w-0 flex-col gap-1">
                            {run.results.map(({ id, code }) =>
                                code === undefined ? null : (
                                    <li key={id} className="wrap-anywhere">
                                        <Failure file={byId.get(id)?.path ?? id} code={code} />
                                    </li>
                                )
                            )}
                        </ul>
                    </li>
                )}
            </ul>
            <DialogActions>
                <Button ref={focusOnMount} variant="primary" onClick={onClose}>
                    {t('addSource.close')}
                </Button>
            </DialogActions>
        </>
    );
}

function Failure({ file, code }: { file: string; code: string }) {
    if (code === 'source.changed' || code === 'source.unreadable') {
        return (
            <FileSentence
                i18nKey={`addSource.reason.${code === 'source.changed' ? 'changed' : 'unreadable'}`}
                file={file}
            />
        );
    }

    return (
        <Trans
            i18nKey="addSource.failedFile"
            values={{ file, code }}
            components={{ file: <span lang={textLang(file)} /> }}
        />
    );
}
