import { MAKE_WORD_MAX_LENGTH } from '@michigo/core/schemas';
import { useQueries } from '@tanstack/react-query';
import { ArrowRight, X } from 'lucide-react';
import { Fragment, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { errorCode } from '@/lib/error-code';
import { textLang } from '@/lib/lang';
import { orpc } from '@/lib/rpc';

import { type Run, readingIn } from './compound';

/** What the popover at a selection asks before its words become one. */
export function CompoundForm({
    run: { text, parts },
    pending,
    onMake,
    onCancel
}: {
    run: Run;
    pending: boolean;
    /** Fails with a code when the word could not be saved. */
    onMake: (reading: string) => Promise<void>;
    onCancel: () => void;
}) {
    const { t } = useTranslation();
    const [typed, setTyped] = useState<string>();
    const [failure, setFailure] = useState<string>();
    // `pending` comes a moment later, and a second Enter can be faster.
    const isRunning = useRef(false);
    const ids = [
        ...new Set(parts.filter(part => !part.unrecognized).map(({ wordId }) => Number(wordId)))
    ];
    const words = useQueries({
        queries: ids.map(id => orpc.words.get.queryOptions({ input: { id } }))
    });
    const readings = parts.map(part => {
        const word = words[ids.indexOf(Number(part.wordId))]?.data;

        return readingIn(
            part.text,
            word?.spellings.find(({ id }) => id === part.spellingId) ?? word?.spellings[0]
        );
    });
    // Half a reading would look finished.
    const reading = typed ?? (readings.includes(undefined) ? '' : readings.join(''));

    async function make() {
        if (isRunning.current) {
            return;
        }
        isRunning.current = true;
        setFailure(undefined);
        try {
            await onMake(reading);
        } catch (error) {
            setFailure(errorCode(error));
        }
        isRunning.current = false;
    }

    return (
        <form
            className="flex flex-col gap-2 text-sm"
            onSubmit={event => {
                event.preventDefault();
                void make();
            }}
        >
            <div className="flex items-center justify-between">
                <h2 className="font-semibold text-heading">{t('compound.title')}</h2>
                <Button
                    variant="ghost"
                    icon={28}
                    aria-label={t('compound.close')}
                    onClick={onCancel}
                >
                    <X aria-hidden />
                </Button>
            </div>
            <p lang="ja" className="flex max-h-32 flex-wrap items-center gap-1.5 overflow-y-auto">
                {parts.map((part, at) => (
                    // oxlint-disable-next-line react/no-array-index-key -- the parts of one fixed run; a word can stand in it twice
                    <Fragment key={at}>
                        {at === 0 ? null : (
                            <span aria-hidden className="text-muted">
                                +
                            </span>
                        )}
                        <Chip>{part.text}</Chip>
                    </Fragment>
                ))}
                <ArrowRight aria-hidden className="size-4 text-muted" />
                <span className="text-base font-semibold text-heading">{text}</span>
            </p>
            <Field label={t('compound.reading')}>
                <Input
                    lang={textLang(reading)}
                    maxLength={MAKE_WORD_MAX_LENGTH}
                    value={reading}
                    onValueChange={setTyped}
                />
            </Field>
            <p className="text-muted">{t('compound.about')}</p>
            {failure === undefined ? null : (
                <p role="alert" className="text-danger">
                    {t('errors.inline', { code: failure })}
                </p>
            )}
            <div className="flex justify-end gap-1.5">
                <Button size="sm" onClick={onCancel}>
                    {t('compound.cancel')}
                </Button>
                {/* aria-disabled keeps the focus on the button while the write runs. */}
                <Button
                    size="sm"
                    variant="primary"
                    type="submit"
                    aria-disabled={pending || undefined}
                    aria-busy={pending || undefined}
                >
                    {t('compound.make')}
                </Button>
            </div>
        </form>
    );
}
