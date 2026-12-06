import { render, screen } from '@testing-library/react';
import { useState } from 'react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';

import '../../i18n';
import { CoverageMeter } from './coverage-meter';

function Meter({ onShowGapWords }: { onShowGapWords: () => void }) {
    const [open, setOpen] = useState(false);

    return (
        <CoverageMeter
            open={open}
            onOpenChange={setOpen}
            scope={{ kind: 'project', sources: 28, average: false }}
            coverage={87.4}
            knownWords={3707}
            totalWords={4812}
            target={95}
            targetSetOn="global"
            wordsLeft={214}
            onShowGapWords={onShowGapWords}
            onChangeTarget={vi.fn<() => void>()}
        />
    );
}

describe('CoverageMeter', () => {
    it('names all three values and closes the details on Show Gap words', async () => {
        const onShowGapWords = vi.fn<() => void>();
        render(<Meter onShowGapWords={onShowGapWords} />);
        const trigger = screen.getByRole('button', {
            name: '87.4% Coverage, 77% Known, 92% Of target. Show the details'
        });

        await userEvent.click(trigger);
        expect(
            await screen.findByRole('dialog', { name: 'Coverage of this Project' })
        ).toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: 'Show Gap words' }));

        expect(onShowGapWords).toHaveBeenCalledOnce();
        await expect.poll(() => screen.queryByRole('dialog')).toBeNull();
    });
});
