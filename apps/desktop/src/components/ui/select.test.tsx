import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';

import { Field } from './field';
import { Select } from './select';

const noteTypes = [
    { value: 'expression', label: 'Expression note' },
    { value: 'reading', label: 'Reading note' },
    { value: 'cloze', label: 'Cloze', disabled: true },
    { value: 'basic', label: 'Basic' }
];

describe('Select', () => {
    it('picks an item with the arrow keys and Enter', async () => {
        const onValueChange = vi.fn<(value: string | null) => void>();
        render(
            <Select
                items={noteTypes}
                aria-label="Note type"
                placeholder="Choose a note type"
                onValueChange={onValueChange}
            />
        );
        const trigger = screen.getByRole('combobox', { name: 'Note type' });
        expect(trigger).toHaveTextContent('Choose a note type');

        await userEvent.tab();
        await userEvent.keyboard('{ArrowDown}');
        await screen.findByRole('listbox', { name: 'Note type' });
        await expect
            .poll(() => document.activeElement)
            .toBe(screen.getByRole('option', { name: 'Expression note' }));

        // Base UI highlights a disabled item, as the listbox pattern allows, but Enter on it picks nothing.
        await userEvent.keyboard('{ArrowDown}{ArrowDown}{Enter}');
        expect(onValueChange).not.toHaveBeenCalled();
        await userEvent.keyboard('{ArrowDown}{Enter}');

        expect(onValueChange).toHaveBeenCalledWith('basic', expect.anything());
        await expect.poll(() => screen.queryByRole('listbox')).toBeNull();
        expect(trigger).toHaveTextContent('Basic');
    });

    it('takes its name and description from the Field', () => {
        render(
            <Field label="Default deck" description="New cards go to this deck.">
                <Select
                    items={[{ value: 'mining', label: 'Japanese::Mining' }]}
                    aria-label="Deck"
                />
            </Field>
        );

        expect(
            screen.getByRole('combobox', {
                name: 'Default deck',
                description: 'New cards go to this deck.'
            })
        ).toBeVisible();
    });
});
