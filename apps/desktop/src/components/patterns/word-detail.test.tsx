import { render, screen } from '@testing-library/react';
import { useState } from 'react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';

import '../../i18n';
import { WordDetail } from './word-detail';

describe('WordDetail', () => {
    it('reports the Known switch as its first control', async () => {
        const onKnownChange = vi.fn<(known: boolean) => void>();

        render(
            <WordDetail spelling="辛い" audio="on" known={false} onKnownChange={onKnownChange} />
        );
        await userEvent.tab();

        expect(screen.getByRole('switch', { name: 'Known' })).toHaveFocus();

        await userEvent.keyboard(' ');

        expect(onKnownChange).toHaveBeenCalledWith(true);
    });

    it('hands the edited note to the callback', async () => {
        const onNoteChange = vi.fn<(text: string) => void>();

        // The pattern is controlled, so the test holds the note as the feature would.
        function Feature() {
            const [note, setNote] = useState('');

            return (
                <WordDetail
                    spelling="辛い"
                    note={note}
                    onNoteChange={text => {
                        setNote(text);
                        onNoteChange(text);
                    }}
                />
            );
        }

        render(<Feature />);
        await userEvent.type(screen.getByRole('textbox', { name: 'My note' }), 'つらい');

        expect(onNoteChange).toHaveBeenLastCalledWith('つらい');
    });
});
