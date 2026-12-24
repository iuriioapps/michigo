import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { Dialog, DialogActions, type DialogProps } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { errorCode } from '@/lib/error-code';
import { textLang } from '@/lib/lang';
import { useOpening } from '@/lib/use-opening';

export interface NameDialogProps {
    open: boolean;
    onClose: () => void;
    title: DialogProps['title'];
    /** What the field asks for, when that is not a name. */
    label?: string;
    /** Whether the learner can leave the field empty. */
    optional?: boolean;
    /** The name the field starts with, such as the current one for Rename. */
    initialName?: string;
    submitLabel: string;
    maxLength?: number;
    /** Gets the trimmed name. The dialog closes once it is done, and stays open with the code when it fails. */
    onSubmit: (name: string) => void | Promise<unknown>;
    /** Where focus goes on close, when the control that opened it may be gone. */
    finalFocus?: DialogProps['finalFocus'];
}

/** One Name field with Cancel and a submit button, for New Project, New group and Rename. */
export function NameDialog({ open, onClose, title, finalFocus, ...props }: NameDialogProps) {
    // A new form on each opening starts from `initialName`; closing keeps the text while it fades.
    const opening = useOpening(open);
    const [pending, setPending] = useState(false);
    // Closing would hide a failure, and the end of this write would close the next dialog.
    const close = () => {
        if (!pending) {
            onClose();
        }
    };

    return (
        <Dialog open={open} onClose={close} title={title} finalFocus={finalFocus}>
            <NameForm
                key={opening}
                open={open}
                onClose={onClose}
                pending={pending}
                setPending={setPending}
                {...props}
            />
        </Dialog>
    );
}

function NameForm({
    open,
    onClose,
    label,
    optional = false,
    initialName = '',
    submitLabel,
    maxLength,
    onSubmit,
    pending,
    setPending
}: Omit<NameDialogProps, 'title' | 'finalFocus'> & {
    pending: boolean;
    setPending: (pending: boolean) => void;
}) {
    const { t } = useTranslation();
    const [name, setName] = useState(initialName);
    const [failure, setFailure] = useState<string>();
    const trimmed = name.trim();

    async function submit() {
        // A second click can land while the dialog fades out.
        if (pending || !open) {
            return;
        }
        setPending(true);
        setFailure(undefined);
        try {
            await onSubmit(trimmed);
            onClose();
        } catch (error) {
            setFailure(errorCode(error));
        } finally {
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
            <Field label={label ?? t('nameDialog.name')}>
                <Input
                    lang={textLang(name)}
                    maxLength={maxLength}
                    value={name}
                    onChange={event => {
                        setName(event.target.value);
                    }}
                />
            </Field>
            {failure === undefined ? null : (
                <p role="alert" className="text-sm text-danger">
                    {t('errors.inline', { code: failure })}
                </p>
            )}
            <DialogActions>
                <Button onClick={onClose} disabled={pending}>
                    {t('nameDialog.cancel')}
                </Button>
                {/* aria-disabled keeps the focus on the button while the write runs. */}
                <Button
                    variant="primary"
                    type="submit"
                    disabled={trimmed === '' && !optional}
                    aria-disabled={pending || undefined}
                    aria-busy={pending || undefined}
                >
                    {submitLabel}
                </Button>
            </DialogActions>
        </form>
    );
}
