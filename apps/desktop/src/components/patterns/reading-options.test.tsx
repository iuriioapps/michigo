import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';

import '../../i18n';
import { ReadingOptionsPanel, type ReadingOptionsValues } from './reading-options';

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

describe('ReadingOptionsPanel', () => {
    it('reports the new text size', async () => {
        const onChange = vi.fn<(change: Partial<ReadingOptionsValues>) => void>();
        render(
            <ReadingOptionsPanel
                values={defaults}
                defaults={defaults}
                jlptListActive={false}
                onChange={onChange}
                onReset={vi.fn<() => void>()}
            />
        );

        await userEvent.click(screen.getByRole('button', { name: 'Larger text' }));

        expect(onChange).toHaveBeenCalledWith({ textSize: 1.1 });
    });

    it('resets once a value differs from the defaults', async () => {
        const onReset = vi.fn<() => void>();
        const { rerender } = render(
            <ReadingOptionsPanel
                values={defaults}
                defaults={defaults}
                jlptListActive={false}
                onChange={vi.fn<() => void>()}
                onReset={onReset}
            />
        );
        const reset = screen.getByRole('button', { name: 'Reset to defaults' });

        expect(reset).toBeDisabled();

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
});
