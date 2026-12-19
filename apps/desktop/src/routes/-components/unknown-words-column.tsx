import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { Meta } from '@/components/ui/meta';
import { Switch } from '@/components/ui/switch';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeaderCell,
    TableRow,
    numericClasses
} from '@/components/ui/table';
import type { FakeWordRow } from '@/fake/words';

export interface UnknownWordsColumnProps {
    /** The unknown words of this Source, most frequent first. */
    rows: readonly FakeWordRow[];
    openId?: string;
    onOpen: (id: string) => void;
    onKnownChange: (id: string, known: boolean) => void;
}

/** The Source's unknown words beside the text, where an ultrawide window has the room. */
export function UnknownWordsColumn({
    rows,
    openId,
    onOpen,
    onKnownChange
}: UnknownWordsColumnProps) {
    const { t } = useTranslation();
    const headingId = useId();

    return (
        <aside
            aria-labelledby={headingId}
            className="flex w-180 flex-none flex-col gap-3 overflow-y-auto border-l border-base px-6 py-8"
        >
            <div className="flex items-baseline gap-2">
                <h2 id={headingId}>{t('reader.unknown.heading')}</h2>
                <Meta>{t('reader.unknown.count', { count: rows.length })}</Meta>
            </div>
            <p className="text-sm text-muted">{t('reader.unknown.note')}</p>
            <Table density="compact">
                <TableHead>
                    <TableRow>
                        <TableHeaderCell>{t('reader.unknown.word')}</TableHeaderCell>
                        <TableHeaderCell>{t('reader.unknown.reading')}</TableHeaderCell>
                        <TableHeaderCell className={numericClasses}>
                            {t('reader.unknown.occurrences')}
                        </TableHeaderCell>
                        <TableHeaderCell>{t('reader.unknown.jlpt')}</TableHeaderCell>
                        <TableHeaderCell>{t('reader.unknown.known')}</TableHeaderCell>
                    </TableRow>
                </TableHead>
                <TableBody>
                    {rows.map(row => (
                        <TableRow key={row.id} aria-selected={row.id === openId}>
                            <TableCell>
                                <button
                                    type="button"
                                    lang="ja"
                                    aria-current={row.id === openId || undefined}
                                    className="cursor-pointer text-base/6 text-heading hover:text-accent"
                                    onClick={() => {
                                        onOpen(row.id);
                                    }}
                                >
                                    {row.spelling}
                                </button>
                            </TableCell>
                            <TableCell lang="ja" className="text-sm">
                                {row.reading}
                            </TableCell>
                            <TableCell className={numericClasses}>
                                {row.occurrences === undefined
                                    ? null
                                    : t('reader.unknown.occurrencesValue', {
                                          value: row.occurrences
                                      })}
                            </TableCell>
                            <TableCell className="text-sm text-muted">
                                {row.jlpt === undefined
                                    ? null
                                    : t('reader.unknown.level', { level: row.jlpt })}
                            </TableCell>
                            <TableCell>
                                {row.kind === 'unrecognized' ? null : (
                                    <Switch
                                        aria-label={t('reader.unknown.markKnown', {
                                            word: row.spelling
                                        })}
                                        checked={row.known}
                                        onCheckedChange={known => {
                                            onKnownChange(row.id, known);
                                        }}
                                    />
                                )}
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </aside>
    );
}
