import { render, screen } from '@testing-library/react';
import { createRef, useState } from 'react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';

import '../../i18n';
import { WordDetail } from './word-detail';

// The pattern is controlled, so the test holds the values as the feature would.
function Feature({
    onTranslationChange,
    onNoteChange
}: {
    onTranslationChange?: (text: string) => void;
    onNoteChange?: (text: string) => void;
}) {
    const [translation, setTranslation] = useState('');
    const [note, setNote] = useState('');

    return (
        <WordDetail
            spelling="辛い"
            translation={translation}
            note={note}
            onTranslationChange={text => {
                setTranslation(text);
                onTranslationChange?.(text);
            }}
            onNoteChange={text => {
                setNote(text);
                onNoteChange?.(text);
            }}
        />
    );
}

describe('WordDetail', () => {
    it('hands the Known switch to the panel through knownRef', async () => {
        const knownRef = createRef<HTMLElement>();
        const onKnownChange = vi.fn<(known: boolean) => void>();

        render(
            <WordDetail
                spelling="辛い"
                audio="on"
                known={false}
                knownRef={knownRef}
                onKnownChange={onKnownChange}
            />
        );
        const known = screen.getByRole('switch', { name: 'Known' });

        expect(knownRef.current).toBe(known);

        knownRef.current?.focus();
        await userEvent.keyboard(' ');

        expect(onKnownChange).toHaveBeenCalledWith(true);
    });

    it('reports the note once, when the field loses focus', async () => {
        const onNoteChange = vi.fn<(text: string) => void>();

        render(<Feature onNoteChange={onNoteChange} />);
        await userEvent.type(screen.getByRole('textbox', { name: 'My note' }), 'つらい');

        expect(onNoteChange).not.toHaveBeenCalled();

        await userEvent.tab();

        expect(onNoteChange).toHaveBeenCalledOnce();
        expect(onNoteChange).toHaveBeenCalledWith('つらい');
    });

    it('reports the translation once on Enter, and not again on blur', async () => {
        const onTranslationChange = vi.fn<(text: string) => void>();

        render(<Feature onTranslationChange={onTranslationChange} />);
        const field = screen.getByRole('textbox', { name: 'My translation' });
        await userEvent.type(field, 'hot{Enter}');

        expect(field).toHaveFocus();

        await userEvent.tab();

        expect(onTranslationChange).toHaveBeenCalledOnce();
        expect(onTranslationChange).toHaveBeenCalledWith('hot');
    });

    it('draws the overline over the high morae and the drop after the drop mora', () => {
        render(
            <WordDetail
                spelling="辛い"
                readings={[
                    {
                        kana: 'からい',
                        pitch: {
                            morae: [
                                { text: 'か', high: false },
                                { text: 'ら', high: true },
                                { text: 'い', high: false }
                            ],
                            position: 2,
                            category: 'nakadaka',
                            sources: ['UniDic Pitch dictionary']
                        }
                    }
                ]}
            />
        );
        // Every element has a solid border style from the base layer, so the width tells.
        const styles = ['か', 'ら', 'い'].map(text => getComputedStyle(screen.getByText(text)));

        expect(styles.map(style => style.borderTopWidth !== '0px')).toEqual([false, true, false]);
        expect(styles.map(style => style.borderRightWidth !== '0px')).toEqual([false, true, false]);
    });
});
