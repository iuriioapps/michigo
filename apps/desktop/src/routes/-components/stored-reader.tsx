import { type SourceText, parseLines } from '@michigo/core/schemas';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { useMemo, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';

import { LoadError } from '@/components/features/load-error';
import { useToastManager } from '@/components/ui/toast';
import { errorCode } from '@/lib/error-code';
import { textLang } from '@/lib/lang';
import { orpc } from '@/lib/rpc';

import { ReaderView } from './reader-view';
import { StoredWord } from './stored-word';
import { blocksOf, markKnown } from './stored-text';

/** The text of a stored Source. Its Known switch and the K key change the marks at once. */
export function StoredReader({ text }: { text: SourceText }) {
    const input = { sourceId: text.source.id };
    const known = useQuery(orpc.words.knownIn.queryOptions({ input }));
    const plain = useMemo(() => blocksOf(parseLines(text)), [text]);
    const [marked, setMarked] = useState(() => ({
        plain,
        known: known.data,
        blocks: markKnown(plain, known.data)
    }));
    const [open, setOpen] = useState<OpenWord>();
    const queryClient = useQueryClient();
    const router = useRouter();
    // What the last K did, for a screen reader: the mark in the text is silent.
    const [said, setSaid] = useState<{
        key: `reader.${'nowKnown' | 'notKnown' | 'noKnown'}`;
        word: string;
    }>();
    const setKnown = useSetKnown(text.source.id, () => {
        setSaid(undefined);
    });
    const isKnown = (wordId: string) => known.data?.includes(Number(wordId)) ?? false;

    // Only the blocks of a word that changed are new, so the others do not draw again.
    if (marked.known !== known.data || marked.plain !== plain) {
        setMarked({
            plain,
            known: known.data,
            blocks: markKnown(marked.plain === plain ? marked.blocks : plain, known.data)
        });
    }
    const tokens = useMemo(
        () => plain.flatMap(block => block.sentences.flatMap(sentence => sentence.tokens)),
        [plain]
    );

    return (
        <>
            <div className="px-7 not-empty:pt-4">
                <LoadError query={known} />
            </div>
            <output className="sr-only">
                {said === undefined ? null : (
                    <Trans
                        i18nKey={said.key}
                        values={{ word: said.word }}
                        components={{ word: <span lang={textLang(said.word)} /> }}
                    />
                )}
            </output>
            <ReaderView
                textOnly
                layout={text.source.format === 'text' ? 'prose' : 'lines'}
                blocks={marked.blocks}
                onOpenWord={(wordId, position) => {
                    const token = tokens[position];

                    setOpen({
                        wordId,
                        text: token?.text ?? '',
                        spellingId: token?.spellingId,
                        position
                    });
                }}
                shortcuts={{
                    k: position => {
                        const token = tokens[position];

                        if (
                            token === undefined ||
                            token.wordId === null ||
                            known.data === undefined
                        ) {
                            return;
                        }
                        if (token.unrecognized) {
                            setSaid({ key: 'reader.noKnown', word: token.text });

                            return;
                        }
                        const next = !isKnown(token.wordId);

                        setKnown(token.wordId, next);
                        setSaid({
                            key: next ? 'reader.nowKnown' : 'reader.notKnown',
                            word: token.text
                        });
                    }
                }}
                detail={
                    open === undefined ? null : (
                        <StoredWord
                            key={open.position}
                            wordId={isPiece(open) ? undefined : Number(open.wordId)}
                            text={open.text}
                            spellingId={open.spellingId}
                            known={known.data === undefined ? undefined : isKnown(open.wordId)}
                            onKnownChange={next => {
                                setKnown(open.wordId, next);
                            }}
                            onPromoted={id => {
                                setOpen({ ...open, wordId: String(id) });
                                // The text is kept for good. The loader reads the Source again.
                                queryClient.removeQueries({ queryKey: orpc.sources.read.key() });
                                void router.invalidate();
                            }}
                        />
                    )
                }
                onCloseDetail={() => {
                    setOpen(undefined);
                }}
            />
        </>
    );
}

interface OpenWord {
    /** The id of the word, or one that `blocksOf` makes for an Unrecognized piece. */
    wordId: string;
    /** As the Source writes it. */
    text: string;
    /** The Spelling that `text` is a form of. */
    spellingId: number | undefined;
    /** The place in the text. A piece that becomes a word stays the same one. */
    position: number;
}

const isPiece = ({ wordId }: OpenWord) => Number.isNaN(Number(wordId));

/** Marks one word Known or not. The page shows it before main has saved it. */
function useSetKnown(sourceId: string, onFailed: () => void) {
    const { t } = useTranslation();
    const toasts = useToastManager();
    const queryClient = useQueryClient();
    const queryKey = orpc.words.knownIn.queryKey({ input: { sourceId } });
    const show = ({ ids, known }: { ids: readonly number[]; known: boolean }) => {
        queryClient.setQueryData(queryKey, current =>
            current === undefined
                ? undefined
                : [...current.filter(id => !ids.includes(id)), ...(known ? ids : [])]
        );
    };
    const { mutate } = useMutation(
        orpc.words.setKnown.mutationOptions({
            // One after the other, so the last choice of the learner is the one that stays.
            scope: { id: 'words.setKnown' },
            onMutate: async input => {
                // A read that started before would bring the old marks back.
                await queryClient.cancelQueries({ queryKey });
                show(input);
            },
            onError: (error, { ids, known }) => {
                show({ ids, known: !known });
                onFailed();
                toasts.add({
                    title: t('errors.inline', { code: errorCode(error) }),
                    type: 'error'
                });
            }
        })
    );

    return (wordId: string, known: boolean) => {
        mutate({ ids: [Number(wordId)], known });
    };
}
