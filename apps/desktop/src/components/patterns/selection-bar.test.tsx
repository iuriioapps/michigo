import { render, screen } from '@testing-library/react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';

import '../../i18n';
import { SelectionBar, type SelectionActionKind } from './selection-bar';

describe('SelectionBar', () => {
    it('reports the action a person picks, and says why another is disabled', async () => {
        const onAction = vi.fn<(kind: SelectionActionKind) => void>();
        render(
            <SelectionBar
                count={3}
                actions={[
                    { kind: 'markKnown' },
                    { kind: 'addToCardQueue', disabledReason: 'Anki is off.' }
                ]}
                onAction={onAction}
            />
        );

        await userEvent.click(screen.getByRole('button', { name: 'Mark Known' }));

        expect(onAction).toHaveBeenCalledExactlyOnceWith('markKnown');
        expect(
            screen.getByRole('button', { name: 'Add to Card Queue' })
        ).toHaveAccessibleDescription('Anki is off.');
    });
});
