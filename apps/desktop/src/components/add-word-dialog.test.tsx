import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';

import '../i18n';

import { AddWordDialog, splitText } from './add-word-dialog';

describe('Add word', () => {
    it('splits text into fixture words and particles, or gives up on unknown text', () => {
        expect(splitText('冒険の旅')?.map(part => part.text)).toEqual(['冒険', 'の', '旅']);
        expect(splitText('魔法使い')?.map(part => part.text)).toEqual(['魔法使い']);
        expect(splitText('ぬるぽ')).toBeUndefined();
    });

    it('adds the ticked parts, with the particle left out by default', async () => {
        const onAdd = vi.fn<(texts: string[]) => void>();
        render(<AddWordDialog open onClose={vi.fn<() => void>()} list="Cooking" onAdd={onAdd} />);

        await userEvent.type(screen.getByRole('textbox', { name: 'Word or text' }), '冒険の旅');

        expect(
            screen.getByText('The words also go into the Word List Cooking.')
        ).toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: 'Add 2 words' }));

        expect(onAdd).toHaveBeenCalledWith(['冒険', '旅']);
    });

    it('offers to promote text it does not recognize', async () => {
        const onAdd = vi.fn<(texts: string[]) => void>();
        render(<AddWordDialog open onClose={vi.fn<() => void>()} onAdd={onAdd} />);

        await userEvent.type(screen.getByRole('textbox', { name: 'Word or text' }), 'ぬるぽ');
        await userEvent.click(screen.getByRole('button', { name: 'Promote and add' }));

        expect(onAdd).toHaveBeenCalledWith(['ぬるぽ']);
    });
});
