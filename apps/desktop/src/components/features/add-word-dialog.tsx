import { type AddWordsInput, MAKE_WORD_MAX_LENGTH, type TextPart } from '@michigo/core/schemas';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { cardClasses } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Meta } from '@/components/ui/meta';
import { useToastManager } from '@/components/ui/toast';
import { errorCode } from '@/lib/error-code';
import { textLang } from '@/lib/lang';
import { orpc } from '@/lib/rpc';
import { useOpening } from '@/lib/use-opening';

export interface AddWordDialogProps {
    open: boolean;
    onClose: () => void;
    /**
     * The Word List the words also go into, when the dialog opens from one.
     * shortcut: they only go into the Word Bank, until Word Lists are stored (#185).
     */
    list?: string;
}

/** Add word: Michigo splits the typed text and adds one word, several parts or promoted text. */
export function AddWordDialog({ open, onClose, list }: AddWordDialogProps) {
    const { t } = useTranslation();
    const toasts = useToastManager();
    const queryClient = useQueryClient();
    // A new form on each opening; a closing one keeps its text while it fades.
    const opening = useOpening(open);
    const [asked, setAsked] = useState({ opening, text: '' });
    const typed = asked.opening === opening ? asked.text.trim() : '';
    const add = useMutation(orpc.words.add.mutationOptions());
    const split = useQuery({
        ...orpc.words.split.queryOptions({
            input: { text: typed },
            // Not again in the refresh after the write, which would hold the dialog open.
            enabled: open && typed !== '' && !add.isPending
        }),
        // The learner can make a Compound meanwhile, so an old answer is of no use.
        gcTime: 0,
        placeholderData: keepPreviousData
    });
    const close = () => {
        // Closing would hide a failure.
        if (!add.isPending) {
            onClose();
        }
    };

    return (
        <Dialog open={open} onClose={close} title={t('addWord.title')} width="md">
            <AddWordForm
                key={opening}
                onTextChange={text => {
                    setAsked({ opening, text });
                }}
                parts={typed === '' ? undefined : split.data}
                isCurrent={split.isSuccess && !split.isPlaceholderData}
                isLooking={typed !== '' && split.isFetching}
                failure={split.isError ? errorCode(split.error) : undefined}
                pending={add.isPending}
                onClose={close}
                list={list}
                onAdd={async parts => {
                    const count = await add.mutateAsync({ text: typed, parts });

                    // A text is kept for good, and a promoted word changes it.
                    queryClient.removeQueries({ queryKey: orpc.sources.read.key() });
                    toasts.add({
                        title: t(count === 0 ? 'addWord.known' : 'addWord.added', { count }),
                        type: 'success'
                    });
                    onClose();
                }}
            />
        </Dialog>
    );
}

export interface AddWordFormProps {
    onTextChange: (text: string) => void;
    /** What Michigo found in the text, or in the one before while it still looks. */
    parts: readonly TextPart[] | undefined;
    /** Whether `parts` belong to the text in the field. */
    isCurrent: boolean;
    /** The tokenizer can be busy with a long Source. */
    isLooking?: boolean;
    /** Why Michigo could not look. */
    failure?: string | undefined;
    pending?: boolean;
    onClose: () => void;
    list?: string | undefined;
    /** Gets the places of the chosen parts. Fails with a code when they could not be saved. */
    onAdd: (parts: AddWordsInput['parts']) => Promise<void>;
}

/** Grammar and noise, which few learners want in the Word Bank. */
const isLeftOut = ({ kind, partOfSpeech }: TextPart) =>
    kind !== 'word' || partOfSpeech === 'particle' || partOfSpeech === 'auxiliary';

export function AddWordForm({
    onTextChange,
    parts = [],
    isCurrent,
    isLooking = false,
    failure,
    pending = false,
    onClose,
    list,
    onAdd
}: AddWordFormProps) {
    const { t } = useTranslation();
    const [text, setText] = useState('');
    // The parts whose box the learner turned, by position.
    const [turned, setTurned] = useState<ReadonlySet<number>>(new Set());
    const [rejected, setRejected] = useState<string>();
    // `pending` comes a moment later, and a second Enter can be faster.
    const isRunning = useRef(false);
    const typed = text.trim();
    const [first] = parts;
    const only = parts.length === 1 ? first : undefined;
    const chosen = parts.flatMap((part, at) =>
        only !== undefined || isLeftOut(part) === turned.has(at) ? [at] : []
    );
    const isEmpty = typed !== '' && isCurrent && parts.length === 0;
    const code = rejected ?? failure;
    const kindOf = ({ kind, partOfSpeech = 'other' }: TextPart) =>
        kind === 'word'
            ? t(`wordView.partOfSpeech.${partOfSpeech}`)
            : t(kind === 'userWord' ? 'addWord.yours' : 'wordView.kind.unrecognized');

    async function submit() {
        if (isRunning.current || !isCurrent || chosen.length === 0) {
            return;
        }
        isRunning.current = true;
        setRejected(undefined);
        try {
            await onAdd(chosen);
        } catch (error) {
            setRejected(errorCode(error));
        }
        isRunning.current = false;
    }

    return (
        <form
            className="flex flex-col gap-4"
            onSubmit={event => {
                event.preventDefault();
                void submit();
            }}
        >
            <Field
                label={t('addWord.text')}
                description={
                    typed === ''
                        ? t('addWord.hint')
                        : text.length === MAKE_WORD_MAX_LENGTH
                          ? t('addWord.longest', { count: MAKE_WORD_MAX_LENGTH })
                          : isEmpty
                            ? t('addWord.noJapanese')
                            : isLooking
                              ? t('addWord.looking')
                              : undefined
                }
            >
                <Input
                    lang={textLang(text)}
                    placeholder={t('addWord.placeholder')}
                    maxLength={MAKE_WORD_MAX_LENGTH}
                    readOnly={pending}
                    value={text}
                    onChange={event => {
                        setText(event.target.value);
                        // While an IME converts text, its letters are no Japanese yet.
                        if (!(
                            event.nativeEvent instanceof InputEvent && event.nativeEvent.isComposing
                        )) {
                            onTextChange(event.target.value);
                        }
                        setTurned(new Set());
                        setRejected(undefined);
                    }}
                    onCompositionEnd={event => {
                        onTextChange(event.currentTarget.value);
                    }}
                />
            </Field>
            {/* What the text holds shows while the learner types, so it is said too. */}
            <output className="sr-only">
                {isLooking
                    ? t('addWord.looking')
                    : !isCurrent || typed === ''
                      ? null
                      : isEmpty
                        ? t('addWord.noJapanese')
                        : only === undefined
                          ? t('addWord.parts', { count: parts.length })
                          : only.kind === 'unrecognized'
                            ? t('addWord.unrecognized')
                            : t('addWord.found')}
            </output>
            {only?.kind === 'unrecognized' ? (
                <Banner tone="warn">{t('addWord.unrecognized')}</Banner>
            ) : only === undefined ? (
                parts.length === 0 ? null : (
                    <fieldset className="flex flex-col gap-2">
                        <legend className="mb-2 text-sm text-muted">
                            {t('addWord.parts', { count: parts.length })}
                        </legend>
                        <div className="flex max-h-60 flex-col gap-2 overflow-y-auto p-1">
                            {parts.map((part, at) => (
                                // oxlint-disable-next-line react/no-array-index-key -- a part's text can repeat, its position cannot
                                <label key={at} className="flex items-center gap-3">
                                    <Checkbox
                                        checked={chosen.includes(at)}
                                        onCheckedChange={() => {
                                            setTurned(current => {
                                                const next = new Set(current);

                                                if (!next.delete(at)) {
                                                    next.add(at);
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
                                    <Meta>{kindOf(part)}</Meta>
                                </label>
                            ))}
                        </div>
                    </fieldset>
                )
            ) : (
                <dl className={`${cardClasses()} grid grid-cols-3 gap-3`}>
                    <div className="flex flex-col gap-0.5">
                        <dt className="text-sm text-muted">{t('addWord.word')}</dt>
                        <dd lang="ja" className="font-semibold text-heading">
                            {only.text}
                        </dd>
                    </div>
                    <div className="flex flex-col gap-0.5">
                        <dt className="text-sm text-muted">{t('addWord.reading')}</dt>
                        <dd lang="ja">{only.reading}</dd>
                    </div>
                    <div className="flex flex-col gap-0.5">
                        <dt className="text-sm text-muted">{t('addWord.partOfSpeechLabel')}</dt>
                        <dd>{kindOf(only)}</dd>
                    </div>
                </dl>
            )}
            {list === undefined || chosen.length === 0 ? null : (
                <Banner tone="info">{t('addWord.alsoList', { count: chosen.length, list })}</Banner>
            )}
            {code === undefined ? null : (
                <p role="alert" className="text-sm text-danger">
                    {t('errors.inline', { code })}
                </p>
            )}
            <DialogActions>
                <Button onClick={onClose} disabled={pending}>
                    {t('addWord.cancel')}
                </Button>
                {/* aria-disabled keeps the focus on the button while the write runs. */}
                <Button
                    variant="primary"
                    type="submit"
                    disabled={!isLooking && (typed === '' || chosen.length === 0)}
                    aria-disabled={pending || isLooking || undefined}
                    aria-busy={pending || isLooking || undefined}
                >
                    {only?.kind === 'unrecognized'
                        ? t('addWord.promote')
                        : parts.length > 1
                          ? t('addWord.addWords', { count: chosen.length })
                          : t('addWord.add')}
                </Button>
            </DialogActions>
        </form>
    );
}
