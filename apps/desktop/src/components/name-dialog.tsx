import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { textLang } from '@/lib/lang';

export interface NameDialogProps {
    open: boolean;
    onClose: () => void;
    title: string;
    /** The name the field starts with, such as the current one for Rename. */
    initialName?: string;
    submitLabel: string;
    maxLength?: number;
    /** Gets the trimmed name; the dialog closes after it. */
    onSubmit: (name: string) => void;
}

/** One Name field with Cancel and a submit button, for New Project, New group and Rename. */
export function NameDialog({ open, onClose, title, ...props }: NameDialogProps) {
    // A new form on each opening starts from `initialName`; closing keeps the text while it fades.
    const [opening, setOpening] = useState(0);
    const [wasOpen, setWasOpen] = useState(open);

    if (open !== wasOpen) {
        setWasOpen(open);

        if (open) {
            setOpening(opening + 1);
        }
    }

    return (
        <Dialog open={open} onClose={onClose} title={title}>
            <NameForm key={opening} onClose={onClose} {...props} />
        </Dialog>
    );
}

function NameForm({
    onClose,
    initialName = '',
    submitLabel,
    maxLength,
    onSubmit
}: Omit<NameDialogProps, 'open' | 'title'>) {
    const { t } = useTranslation();
    const [name, setName] = useState(initialName);
    const trimmed = name.trim();

    return (
        <form
            className="flex flex-col gap-4"
            onSubmit={event => {
                event.preventDefault();
                onSubmit(trimmed);
                onClose();
            }}
        >
            <Field label={t('nameDialog.name')}>
                <Input
                    lang={textLang(name)}
                    maxLength={maxLength}
                    value={name}
                    onChange={event => {
                        setName(event.target.value);
                    }}
                />
            </Field>
            <DialogActions>
                <Button onClick={onClose}>{t('nameDialog.cancel')}</Button>
                <Button variant="primary" type="submit" disabled={trimmed === ''}>
                    {submitLabel}
                </Button>
            </DialogActions>
        </form>
    );
}
