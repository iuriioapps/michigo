import { render, screen } from '@testing-library/react';
import { useState } from 'react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it } from 'vitest';

import { Checkbox } from './checkbox';
import { Field } from './field';
import { Input, Textarea } from './input';

// A select-all box: mixed while some rows are selected, as a table header uses it.
function SelectAll() {
    const [checked, setChecked] = useState(false);
    const [indeterminate, setIndeterminate] = useState(true);

    return (
        <Checkbox
            aria-label="Select all"
            checked={checked}
            indeterminate={indeterminate}
            onCheckedChange={next => {
                setChecked(next);
                setIndeterminate(false);
            }}
        />
    );
}

describe('Checkbox', () => {
    it('leaves the mixed state for checked, then unchecked, on clicks', async () => {
        render(<SelectAll />);
        const box = screen.getByRole('checkbox', { name: 'Select all' });

        expect(box).toHaveAttribute('aria-checked', 'mixed');

        await userEvent.click(box);
        expect(box).toHaveAttribute('aria-checked', 'true');

        await userEvent.click(box);
        expect(box).toHaveAttribute('aria-checked', 'false');
    });
});

describe('Field', () => {
    it('names the control by its label and describes it by the description and the error', () => {
        render(
            <Field
                label="Coverage target"
                description="Counted over all Sources."
                error="Enter 50% to 100%."
            >
                <Input defaultValue="120%" />
            </Field>
        );
        const input = screen.getByRole('textbox', { name: 'Coverage target' });

        expect(input).toHaveAccessibleDescription(
            /Counted over all Sources\..*Enter 50% to 100%\./u
        );
        expect(input).toHaveAttribute('aria-invalid', 'true');
    });

    it('focuses the control when the label is clicked', async () => {
        render(
            <Field label="Name">
                <Input />
            </Field>
        );

        await userEvent.click(screen.getByText('Name'));

        expect(screen.getByRole('textbox', { name: 'Name' })).toHaveFocus();
    });

    it('labels a Textarea and keeps its value', () => {
        render(
            <Field label="My note">
                <Textarea defaultValue="spicy" />
            </Field>
        );

        expect(screen.getByRole('textbox', { name: 'My note' })).toHaveValue('spicy');
    });

    it('keeps the label linked when a Textarea gets its own id', async () => {
        render(
            <Field label="My note">
                <Textarea id="note" />
            </Field>
        );

        await userEvent.click(screen.getByText('My note'));

        expect(screen.getByRole('textbox', { name: 'My note' })).toHaveFocus();
    });
});
