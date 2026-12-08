import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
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
import { ankiUpdate } from '@/fake/imports';

type Step = 'rule' | 'preview';

const allDecks = '';

const items = (values: readonly string[]) => values.map(value => ({ value, label: value }));

/**
 * Update from Anki: a rule for where the words are, then a preview of the words a mature card
 * makes Known. It only marks words Known.
 * shortcut: Anki is not asked; the steps show the fixture notes, until the Anki feature reads them.
 */
export function AnkiUpdateDialog(props: { open: boolean; onClose: () => void }) {
    // A new body after each closing fade, so the next opening starts over and still fades in.
    const [round, setRound] = useState(0);

    return (
        <AnkiUpdate
            key={round}
            {...props}
            onClosed={() => {
                setRound(count => count + 1);
            }}
        />
    );
}

function AnkiUpdate({
    open,
    onClose,
    onClosed
}: {
    open: boolean;
    onClose: () => void;
    onClosed: () => void;
}) {
    const { t } = useTranslation();
    const toasts = useToastManager();
    const [step, setStep] = useState<Step>('rule');
    const [noteType, setNoteType] = useState(ankiUpdate.noteTypes[0] ?? '');
    const [field, setField] = useState(ankiUpdate.fields[0] ?? '');
    // Every deck is a value of its own, so Base UI does not draw it as a placeholder.
    const [deck, setDeck] = useState(allDecks);
    const [unticked, setUnticked] = useState<ReadonlySet<string>>(new Set());
    const chosen = ankiUpdate.words.filter(word => !unticked.has(word.id)).length;
    const close = onClose;

    return (
        <Dialog
            open={open}
            onClose={close}
            onClosed={onClosed}
            title={
                step === 'rule'
                    ? t('ankiUpdate.ruleTitle')
                    : t('ankiUpdate.previewTitle', { count: ankiUpdate.words.length })
            }
            width={step === 'rule' ? 'md' : 'lg'}
        >
            {step === 'rule' ? (
                <>
                    <p className="text-[13px] text-muted">{t('ankiUpdate.ruleHint')}</p>
                    <Field label={t('ankiUpdate.noteType')}>
                        <Select
                            aria-label={t('ankiUpdate.noteType')}
                            items={items(ankiUpdate.noteTypes)}
                            value={noteType}
                            onValueChange={value => {
                                if (value !== null) {
                                    setNoteType(value);
                                }
                            }}
                        />
                    </Field>
                    <Field label={t('ankiUpdate.field')}>
                        <Select
                            aria-label={t('ankiUpdate.field')}
                            items={items(ankiUpdate.fields)}
                            value={field}
                            onValueChange={value => {
                                if (value !== null) {
                                    setField(value);
                                }
                            }}
                        />
                    </Field>
                    <Field label={t('ankiUpdate.deck')}>
                        <Select
                            aria-label={t('ankiUpdate.deck')}
                            items={[
                                { value: allDecks, label: t('ankiUpdate.allDecks') },
                                ...items(ankiUpdate.decks)
                            ]}
                            value={deck}
                            onValueChange={value => {
                                if (value !== null) {
                                    setDeck(value);
                                }
                            }}
                        />
                    </Field>
                    <DialogActions>
                        <Button onClick={close}>{t('ankiUpdate.cancel')}</Button>
                        <Button
                            variant="primary"
                            onClick={() => {
                                setStep('preview');
                            }}
                        >
                            {t('ankiUpdate.continue')}
                        </Button>
                    </DialogActions>
                </>
            ) : (
                <>
                    <p className="text-[13px] text-muted">
                        {t('ankiUpdate.rules', { noteType, field })}
                    </p>
                    <Table density="compact">
                        <TableHead>
                            <TableRow>
                                <TableHeaderCell>
                                    <span className="sr-only">{t('ankiUpdate.include')}</span>
                                </TableHeaderCell>
                                <TableHeaderCell>{t('ankiUpdate.word')}</TableHeaderCell>
                                <TableHeaderCell>{t('ankiUpdate.reading')}</TableHeaderCell>
                                <TableHeaderCell>{t('ankiUpdate.meaning')}</TableHeaderCell>
                                <TableHeaderCell>{t('ankiUpdate.from')}</TableHeaderCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {ankiUpdate.words.map(word => (
                                <TableRow key={word.id}>
                                    <TableCell>
                                        <Checkbox
                                            aria-label={t('ankiUpdate.includeWord', {
                                                word: word.spelling
                                            })}
                                            checked={!unticked.has(word.id)}
                                            onCheckedChange={checked => {
                                                setUnticked(current => {
                                                    const next = new Set(current);

                                                    if (checked) {
                                                        next.delete(word.id);
                                                    } else {
                                                        next.add(word.id);
                                                    }

                                                    return next;
                                                });
                                            }}
                                        />
                                    </TableCell>
                                    <TableCell lang="ja">{word.spelling}</TableCell>
                                    <TableCell lang="ja">{word.reading}</TableCell>
                                    <TableCell>{word.meaning}</TableCell>
                                    <TableCell>{word.from}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                    <p className="text-[13px] text-muted">{t('ankiUpdate.homograph')}</p>
                    <Banner tone="info">
                        {t('ankiUpdate.skipped', { count: ankiUpdate.skippedSentences })}
                    </Banner>
                    <DialogActions>
                        <Button onClick={close}>{t('ankiUpdate.cancel')}</Button>
                        <Button
                            variant="primary"
                            disabled={chosen === 0}
                            onClick={() => {
                                toasts.add({
                                    title: t('ankiUpdate.done', { count: chosen }),
                                    type: 'success'
                                });
                                close();
                            }}
                        >
                            {t('ankiUpdate.mark', { count: chosen })}
                        </Button>
                    </DialogActions>
                </>
            )}
        </Dialog>
    );
}
