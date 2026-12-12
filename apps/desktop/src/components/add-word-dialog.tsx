import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { cardClasses } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Meta } from '@/components/ui/meta';
import { words } from '@/fake/words';
import { textLang } from '@/lib/lang';
import { useOpening } from '@/lib/use-opening';

interface Part {
    text: string;
    reading: string;
    /** A key under `addWord.partOfSpeech`. */
    partOfSpeech: 'noun' | 'verb' | 'adjective' | 'adverb' | 'expression' | 'name' | 'particle';
}

const particles = ['の', 'は', 'を', 'に', 'が', 'と', 'で', 'も'];

/**
 * Splits text into fixture words and particles, longest match first, or returns undefined when
 * some of it is not a known word.
 * shortcut: a stand-in for the tokenizer, until the Add word feature asks main to tokenize.
 */
export function splitText(text: string): Part[] | undefined {
    const parts: Part[] = [];
    let rest = text.trim();

    while (rest !== '') {
        const word = words
            .filter(candidate => candidate.kind === 'word' && rest.startsWith(candidate.spelling))
            .toSorted((a, b) => b.spelling.length - a.spelling.length)[0];
        const particle = particles.find(candidate => rest.startsWith(candidate));

        if (word !== undefined) {
            parts.push({
                text: word.spelling,
                reading: word.reading ?? word.spelling,
                partOfSpeech: word.partOfSpeech
            });
            rest = rest.slice(word.spelling.length);
        } else if (particle === undefined) {
            return undefined;
        } else {
            parts.push({ text: particle, reading: particle, partOfSpeech: 'particle' });
            rest = rest.slice(particle.length);
        }
    }

    return parts;
}

export interface AddWordDialogProps {
    open: boolean;
    onClose: () => void;
    /** The Word List the words also go into, when the dialog opens from one. */
    list?: string;
    /** Gets the texts to add; the dialog closes after it. */
    onAdd: (texts: string[]) => void;
}

/** Add word: Michigo splits the typed text and adds one word, several parts or promoted text. */
export function AddWordDialog({ open, onClose, list, onAdd }: AddWordDialogProps) {
    const { t } = useTranslation();
    // A new form on each opening; a closing one keeps its text while it fades.
    const opening = useOpening(open);

    return (
        <Dialog open={open} onClose={onClose} title={t('addWord.title')} width="md">
            <AddWordForm key={opening} onClose={onClose} list={list} onAdd={onAdd} />
        </Dialog>
    );
}

function AddWordForm({ onClose, list, onAdd }: Omit<AddWordDialogProps, 'open'>) {
    const { t } = useTranslation();
    const [text, setText] = useState('');
    // The parts the learner unticked, by position.
    const [skipped, setSkipped] = useState<ReadonlySet<number>>(new Set());
    const typed = text.trim();
    const parts = typed === '' ? [] : splitText(typed);
    // A particle starts unticked, as the canvas draws it.
    const ticked = (index: number) =>
        parts?.[index]?.partOfSpeech === 'particle' ? skipped.has(index) : !skipped.has(index);
    const chosen = (parts ?? []).filter((_part, index) => ticked(index));
    const first = parts?.[0];

    return (
        <form
            className="flex flex-col gap-4"
            onSubmit={event => {
                event.preventDefault();
                onAdd(parts === undefined ? [typed] : chosen.map(part => part.text));
                onClose();
            }}
        >
            <Field
                label={t('addWord.text')}
                description={typed === '' ? t('addWord.hint') : undefined}
            >
                <Input
                    lang={textLang(text)}
                    placeholder={t('addWord.placeholder')}
                    value={text}
                    onChange={event => {
                        setText(event.target.value);
                        setSkipped(new Set());
                    }}
                />
            </Field>
            {parts === undefined ? (
                <Banner tone="warn">{t('addWord.unrecognized')}</Banner>
            ) : parts.length === 1 && first !== undefined ? (
                <dl className={`${cardClasses()} grid grid-cols-3 gap-3`}>
                    <div className="flex flex-col gap-0.5">
                        <dt className="text-[13px] text-muted">{t('addWord.word')}</dt>
                        <dd lang="ja" className="font-semibold text-heading">
                            {first.text}
                        </dd>
                    </div>
                    <div className="flex flex-col gap-0.5">
                        <dt className="text-[13px] text-muted">{t('addWord.reading')}</dt>
                        <dd lang="ja">{first.reading}</dd>
                    </div>
                    <div className="flex flex-col gap-0.5">
                        <dt className="text-[13px] text-muted">{t('addWord.partOfSpeechLabel')}</dt>
                        <dd>{t(`addWord.partOfSpeech.${first.partOfSpeech}`)}</dd>
                    </div>
                </dl>
            ) : parts.length > 1 ? (
                <fieldset className="flex flex-col gap-2">
                    <legend className="mb-2 text-[13px] text-muted">
                        {t('addWord.parts', { count: parts.length })}
                    </legend>
                    {parts.map((part, index) => (
                        // Positions are fixed while the text stays the same.
                        // oxlint-disable-next-line react/no-array-index-key -- a part's text can repeat, its position cannot
                        <label key={index} className="flex items-center gap-3">
                            <Checkbox
                                checked={ticked(index)}
                                onCheckedChange={() => {
                                    setSkipped(current => {
                                        const next = new Set(current);

                                        if (next.has(index)) {
                                            next.delete(index);
                                        } else {
                                            next.add(index);
                                        }

                                        return next;
                                    });
                                }}
                            />
                            <span lang="ja" className="font-semibold text-heading">
                                {part.text}
                            </span>
                            <span lang="ja" className="text-muted">
                                {part.reading}
                            </span>
                            <Meta>{t(`addWord.partOfSpeech.${part.partOfSpeech}`)}</Meta>
                        </label>
                    ))}
                </fieldset>
            ) : null}
            {list === undefined || typed === '' ? null : (
                <Banner tone="info">
                    {t('addWord.alsoList', { count: Math.max(1, chosen.length), list })}
                </Banner>
            )}
            <DialogActions>
                <Button onClick={onClose}>{t('addWord.cancel')}</Button>
                <Button
                    variant="primary"
                    type="submit"
                    disabled={typed === '' || (parts !== undefined && chosen.length === 0)}
                >
                    {parts === undefined
                        ? t('addWord.promote')
                        : parts.length > 1
                          ? t('addWord.addWords', { count: chosen.length })
                          : t('addWord.add')}
                </Button>
            </DialogActions>
        </form>
    );
}
