import { render, screen } from '@testing-library/react';
import { useState } from 'react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';

import '../../i18n';
import {
    ReadingOptions,
    ReadingOptionsPanel,
    type ReadingOptionsPanelProps,
    type ReadingOptionsValues
} from './reading-options';

const defaults: ReadingOptionsValues = {
    textSize: 1,
    font: 'mincho',
    lineSpacing: 'normal',
    colors: 'theme',
    customText: '#39322b',
    customBackground: '#e9f0e4',
    highlightUnknown: true,
    jlptColors: false,
    lineNumbers: false
};

function renderPanel(props: Partial<ReadingOptionsPanelProps> = {}) {
    return render(
        <ReadingOptionsPanel
            values={defaults}
            defaults={defaults}
            jlptListActive={false}
            onChange={vi.fn<() => void>()}
            onReset={vi.fn<() => void>()}
            {...props}
        />
    );
}

function Harness() {
    const [values, setValues] = useState({ ...defaults, lineNumbers: true });
    return (
        <ReadingOptions
            defaultOpen
            values={values}
            defaults={defaults}
            jlptListActive={false}
            onChange={change => setValues({ ...values, ...change })}
            onReset={() => setValues(defaults)}
        />
    );
}

describe('ReadingOptionsPanel', () => {
    it('reports the new text size', async () => {
        const onChange = vi.fn<(change: Partial<ReadingOptionsValues>) => void>();
        renderPanel({ onChange });

        await userEvent.click(screen.getByRole('button', { name: 'Larger text' }));

        expect(onChange).toHaveBeenCalledWith({ textSize: 1.1 });
    });

    it('resets only once a value differs from the defaults', async () => {
        const onReset = vi.fn<() => void>();
        const { rerender } = renderPanel({ onReset });
        const reset = screen.getByRole('button', { name: 'Reset to defaults' });

        expect(reset).toHaveAttribute('aria-disabled', 'true');
        reset.focus();
        await userEvent.keyboard('{Enter}');
        expect(onReset).not.toHaveBeenCalled();

        rerender(
            <ReadingOptionsPanel
                values={{ ...defaults, lineNumbers: true }}
                defaults={defaults}
                jlptListActive={false}
                onChange={vi.fn<() => void>()}
                onReset={onReset}
            />
        );
        await userEvent.click(reset);

        expect(onReset).toHaveBeenCalledOnce();
    });

    it('offers Color by JLPT level only while a JLPT list is active', () => {
        const { rerender } = renderPanel();

        expect(screen.queryByRole('switch', { name: 'Color by JLPT level' })).toBeNull();

        rerender(
            <ReadingOptionsPanel
                values={defaults}
                defaults={defaults}
                jlptListActive
                onChange={vi.fn<() => void>()}
                onReset={vi.fn<() => void>()}
            />
        );

        expect(screen.getByRole('switch', { name: 'Color by JLPT level' })).toBeVisible();
    });

    it('reports a typed hex color once, on blur', async () => {
        const onChange = vi.fn<(change: Partial<ReadingOptionsValues>) => void>();
        renderPanel({ values: { ...defaults, colors: 'custom' }, onChange });
        const hex = screen.getByRole('textbox', { name: 'Text color, hex value' });

        await userEvent.clear(hex);
        await userEvent.type(hex, '#12345');
        expect(hex).toHaveAttribute('aria-invalid', 'true');
        await userEvent.type(hex, '6');
        expect(hex).toHaveAttribute('aria-invalid', 'false');
        expect(onChange).not.toHaveBeenCalled();

        await userEvent.tab();

        expect(onChange).toHaveBeenCalledExactlyOnceWith({ customText: '#123456' });
    });
});

describe('ReadingOptions', () => {
    it('keeps the focus on Reset after a reset from the keyboard', async () => {
        render(<Harness />);
        const reset = await screen.findByRole('button', { name: 'Reset to defaults' });
        reset.focus();

        await userEvent.keyboard('{Enter}');

        expect(reset).toHaveAttribute('aria-disabled', 'true');
        expect(reset).toHaveFocus();
        expect(screen.getByRole('dialog', { name: 'Reading options' })).toContainElement(reset);
    });
});
