import {
    type EditWordInput,
    MAKE_WORD_MAX_LENGTH,
    type PartOfSpeech,
    PartOfSpeechSchema,
    kanaOf
} from '@michigo/core/schemas';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { LoadError } from '@/components/features/load-error';
import { NameDialog } from '@/components/features/name-dialog';
import { WordDetail } from '@/components/patterns/word-detail';
import { ConfirmDialog } from '@/components/ui/dialog';
import { useToastManager } from '@/components/ui/toast';
import { errorCode } from '@/lib/error-code';
import { textLang } from '@/lib/lang';
import { orpc } from '@/lib/rpc';

import { useMakeWord } from './use-make-word';
import { useIsWordActionPending, useWordAction } from './use-word-action';

/**
 * The Word detail of a stored word or an Unrecognized piece.
 * shortcut: a text whose save fails after the panel closed is gone, and only a toast says so.
 * shortcut: no Word Lists, Names and Stopwords (#185, #187), no Dictionary and no Examples.
 */
export function StoredWord({
    wordId,
    text,
    spellingId,
    known,
    onKnownChange,
    onPromoted,
    onGone
}: {
    /** None for an Unrecognized piece. */
    wordId?: number;
    /** As the Source writes it, or the piece. */
    text: string;
    /** The Spelling that `text` is a form of. Without it, the first one. */
    spellingId?: number;
    /** While it is not given, the one that is stored. */
    known?: boolean;
    onKnownChange: (known: boolean) => void;
    onPromoted: (wordId: number) => void;
    /** The word was deleted, so there is nothing to show. */
    onGone: () => void;
}) {
    const { t } = useTranslation();
    const [isPromoting, setPromoting] = useState(false);
    const [isDeleting, setDeleting] = useState(false);
    const run = useWordAction();
    const isActionPending = useIsWordActionPending();
    const knownSwitch = useRef<HTMLElement>(null);
    const word = useQuery(
        orpc.words.get.queryOptions({
            input: { id: wordId ?? 0 },
            enabled: wordId !== undefined
        })
    );
    const isGone = word.error !== null && errorCode(word.error) === 'word.notFound';
    const close = useEffectEvent(onGone);
    useEffect(() => {
        if (isGone) {
            close();
        }
    }, [isGone]);
    const { make, isSuccess: isMade } = useMakeWord(onPromoted);
    const edit = useEditWord();
    const write = async (change: Omit<EditWordInput, 'id'>) =>
        wordId === undefined ? undefined : edit({ id: wordId, ...change });
    // A word that was just promoted is not read yet, and is not Known.
    const current = known ?? word.data?.known ?? (isMade ? false : undefined);
    const [lastKnown, setLastKnown] = useState(current);
    if (current !== undefined && current !== lastKnown) {
        setLastKnown(current);
    }

    const spellings = word.data?.spellings;
    const spelling = spellings?.find(({ id }) => id === spellingId) ?? spellings?.[0];
    const isOwn = word.data !== undefined && word.data.kind !== 'word';
    const kana = spelling === undefined ? '' : kanaOf(spelling);
    const classes = word.data?.partsOfSpeech ?? [];
    const labels = new Map<string, PartOfSpeech>(
        PartOfSpeechSchema.options.map(value => [t(`wordView.partOfSpeech.${value}`), value])
    );
    const choose = (partsOfSpeech: PartOfSpeech[] | null) => {
        // The hook names a failure.
        write({ partsOfSpeech }).catch(() => undefined);
    };

    return (
        <>
            {wordId === undefined ? (
                <WordDetail
                    limited
                    kind="unrecognized"
                    spelling={text}
                    onPromote={() => {
                        setPromoting(true);
                    }}
                />
            ) : (
                <>
                    <LoadError query={word} />
                    <WordDetail
                        limited
                        kind={word.data?.kind}
                        spelling={text}
                        lemma={spelling?.text}
                        // The learner's own reading stays as it was typed.
                        readings={
                            isOwn
                                ? [{ kana: spelling?.reading ?? '' }]
                                : kana === ''
                                  ? undefined
                                  : [{ kana }]
                        }
                        onReadingChange={reading => write({ reading })}
                        knownRef={knownSwitch}
                        // The switch stays while the word is read, or the focus would go with it.
                        known={current ?? lastKnown}
                        onKnownChange={onKnownChange}
                        partsOfSpeech={
                            word.data && classes.map(value => t(`wordView.partOfSpeech.${value}`))
                        }
                        partsOfSpeechChanged={word.data?.partsOfSpeechChanged}
                        addablePartsOfSpeech={[...labels]
                            .filter(([, value]) => !classes.includes(value))
                            .map(([label]) => label)}
                        onAddPartOfSpeech={label => {
                            const added = labels.get(label ?? '');

                            if (added !== undefined) {
                                choose([...classes, added]);
                            }
                        }}
                        onRemovePartOfSpeech={label => {
                            choose(classes.filter(value => value !== labels.get(label)));
                        }}
                        onResetPartsOfSpeech={() => {
                            choose(null);
                        }}
                        translation={word.data?.translation}
                        onTranslationChange={translation => write({ translation })}
                        note={word.data?.note}
                        onNoteChange={note => write({ note })}
                        onDelete={() => {
                            setDeleting(true);
                        }}
                    />
                </>
            )}
            <ConfirmDialog
                open={isDeleting}
                onClose={() => {
                    setDeleting(false);
                }}
                // One action on words runs at a time, and Cancel still works meanwhile.
                disabled={isActionPending}
                tone="danger"
                title={
                    <Trans
                        i18nKey={
                            word.data?.kind === 'compound'
                                ? 'deleteWord.compoundTitle'
                                : 'deleteWord.title'
                        }
                        values={{ text }}
                        components={{ text: <span lang={textLang(text)} /> }}
                    />
                }
                confirmLabel={t(
                    word.data?.kind === 'compound'
                        ? 'patterns.wordDetail.deleteCompound'
                        : 'patterns.wordDetail.deleteWord'
                )}
                cancelLabel={t('deleteWord.cancel')}
                onConfirm={() => {
                    if (wordId !== undefined) {
                        run({ kind: 'delete', ids: [wordId] });
                        onGone();
                    }
                }}
            >
                <p>
                    {t(
                        word.data?.kind === 'compound'
                            ? 'deleteWord.compoundBody'
                            : 'deleteWord.body'
                    )}
                </p>
                <p>{t('deleteWord.loss')}</p>
            </ConfirmDialog>
            {/* It outlives the promotion, so that it can give the focus to what took the place of its button. */}
            <NameDialog
                open={isPromoting}
                onClose={() => {
                    setPromoting(false);
                }}
                title={
                    <Trans
                        i18nKey="promote.title"
                        values={{ text }}
                        components={{ text: <span lang={textLang(text)} /> }}
                    />
                }
                label={t('promote.reading')}
                optional
                maxLength={MAKE_WORD_MAX_LENGTH}
                submitLabel={t('promote.submit')}
                finalFocus={() => knownSwitch.current ?? true}
                onSubmit={reading => make({ kind: 'promoted', text, reading })}
            />
        </>
    );
}

/** Saves what the learner says about a word. The chips change before main has saved them. */
function useEditWord() {
    const { t } = useTranslation();
    const toasts = useToastManager();
    const queryClient = useQueryClient();
    const { mutateAsync } = useMutation(
        orpc.words.edit.mutationOptions({
            // One after the other, so the last choice of the learner is the one that stays.
            scope: { id: 'words.edit' },
            onMutate: async ({ id, partsOfSpeech }) => {
                const queryKey = orpc.words.get.queryKey({ input: { id } });

                if (partsOfSpeech !== undefined) {
                    // A read that started before would bring the old chips back.
                    await queryClient.cancelQueries({ queryKey });
                    queryClient.setQueryData(
                        queryKey,
                        word =>
                            word && {
                                ...word,
                                // Only main knows the tokenizer value, so its chips come with the refresh.
                                partsOfSpeech: partsOfSpeech ?? word.partsOfSpeech,
                                partsOfSpeechChanged: partsOfSpeech !== null
                            }
                    );
                }
            },
            // The refresh that follows brings the stored chips back.
            onError: error => {
                toasts.add({
                    title: t('errors.inline', { code: errorCode(error) }),
                    type: 'error'
                });
            }
        })
    );

    return mutateAsync;
}
