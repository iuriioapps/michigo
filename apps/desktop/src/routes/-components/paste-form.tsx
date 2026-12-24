import {
    CreateSourceInputSchema,
    PASTED_TEXT_MAX_LENGTH,
    SOURCE_TITLE_MAX_LENGTH
} from '@michigo/core/schemas';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { DialogActions } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { useToastManager } from '@/components/ui/toast';
import { errorCode } from '@/lib/error-code';
import { textLang } from '@/lib/lang';

export interface PastedSource {
    title: string;
    text: string;
}

// The step replaces the button just pressed, so focus goes to its first field.
const focusOnMount = (element: HTMLElement | null) => {
    element?.focus();
};

/** The first line, cut to the longest title but not through a character. */
const titleOf = (text: string) =>
    (text.trimStart().split('\n', 1)[0] ?? '')
        .trim()
        .slice(0, SOURCE_TITLE_MAX_LENGTH)
        .replace(/[\uD800-\uDBFF]$/, '');

/** A text and its title, with Cancel and Add Source. */
export function PasteForm({
    pending,
    setPending,
    onPaste,
    onClose
}: {
    /** Held by the dialog, which stays open while the text is read. */
    pending: boolean;
    setPending: (pending: boolean) => void;
    onPaste: (source: PastedSource) => Promise<unknown>;
    onClose: () => void;
}) {
    const { t } = useTranslation();
    const toasts = useToastManager();
    const [text, setText] = useState('');
    const [typedTitle, setTitle] = useState<string>();
    const [failure, setFailure] = useState<string>();
    // The first line names the Source until the learner types a title.
    const title = typedTitle ?? titleOf(text);

    async function submit() {
        if (pending) {
            return;
        }
        if (text.length > PASTED_TEXT_MAX_LENGTH) {
            setFailure(t('addSource.tooLong', { count: PASTED_TEXT_MAX_LENGTH }));

            return;
        }
        setPending(true);
        setFailure(undefined);
        try {
            await onPaste({ title: title.trim(), text });
            toasts.add({ title: t('addSource.added'), type: 'success' });
            onClose();
        } catch (error) {
            const code = errorCode(error);

            setFailure(
                code === 'source.noJapanese'
                    ? t('addSource.noJapanese')
                    : t('errors.inline', { code })
            );
            // Only here: after a save the button stays off while the dialog fades, or a second press
            // would save the text twice.
            setPending(false);
        }
    }

    return (
        <form
            className="flex flex-col gap-4"
            onSubmit={event => {
                event.preventDefault();
                void submit();
            }}
        >
            <Field label={t('addSource.text')}>
                <Textarea
                    ref={focusOnMount}
                    rows={7}
                    lang={textLang(text)}
                    value={text}
                    onValueChange={value => {
                        setText(value);
                        setFailure(undefined);
                    }}
                    readOnly={pending}
                />
            </Field>
            <Field label={t('addSource.titleLabel')}>
                <Input
                    required
                    maxLength={SOURCE_TITLE_MAX_LENGTH}
                    lang={textLang(title)}
                    value={title}
                    onValueChange={setTitle}
                    readOnly={pending}
                />
            </Field>
            {failure === undefined ? null : (
                <p role="alert" className="text-sm text-danger">
                    {failure}
                </p>
            )}
            <output className={pending ? 'text-sm text-muted' : 'sr-only'}>
                {pending ? t('addSource.reading') : null}
            </output>
            <DialogActions>
                <Button onClick={onClose} disabled={pending}>
                    {t('addSource.cancel')}
                </Button>
                {/* aria-disabled keeps the focus on the button while the text is read. */}
                <Button
                    variant="primary"
                    type="submit"
                    disabled={
                        text.trim() === '' ||
                        !CreateSourceInputSchema.shape.title.safeParse(title).success
                    }
                    aria-disabled={pending || undefined}
                    aria-busy={pending || undefined}
                >
                    {t('addSource.addSource')}
                </Button>
            </DialogActions>
        </form>
    );
}
