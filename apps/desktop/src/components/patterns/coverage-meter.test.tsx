import { render, screen } from '@testing-library/react';
import { useState } from 'react';
import { userEvent } from 'vitest/browser';
import { describe, expect, it, vi } from 'vitest';

import '../../i18n';
import { CoverageMeter } from './coverage-meter';

function Meter({
    onShowGapWords,
    onChangeTarget = vi.fn<() => void>(),
    coverage = 87.4
}: {
    onShowGapWords: () => void;
    onChangeTarget?: () => void;
    coverage?: number;
}) {
    const [open, setOpen] = useState(false);

    return (
        <CoverageMeter
            open={open}
            onOpenChange={setOpen}
            scope={{ kind: 'project', sources: 28, average: false }}
            coverage={coverage}
            knownWords={3707}
            totalWords={4812}
            target={95}
            targetSetOn="global"
            wordsLeft={214}
            onShowGapWords={onShowGapWords}
            onChangeTarget={onChangeTarget}
        />
    );
}

describe('CoverageMeter', () => {
    it('names all three values and closes the details on Show Gap words', async () => {
        const onShowGapWords = vi.fn<() => void>();
        render(<Meter onShowGapWords={onShowGapWords} />);
        const trigger = screen.getByRole('button', {
            name: '87.4% Coverage, 77% Known, 92% Of target. The target is 95%. Show the details'
        });

        await userEvent.click(trigger);
        expect(
            await screen.findByRole('dialog', { name: 'Coverage of this Project' })
        ).toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: 'Show Gap words' }));

        expect(onShowGapWords).toHaveBeenCalledOnce();
        await expect.poll(() => screen.queryByRole('dialog')).toBeNull();
    });

    it('never rounds up to the target, and hides Show Gap words once it is reached', async () => {
        const onChangeTarget = vi.fn<() => void>();
        const { rerender } = render(
            <Meter onShowGapWords={vi.fn<() => void>()} coverage={94.96} />
        );

        expect(
            screen.getByRole('button', { name: /^94\.9% Coverage.*99% Of target/ })
        ).toBeInTheDocument();

        rerender(
            <Meter
                onShowGapWords={vi.fn<() => void>()}
                onChangeTarget={onChangeTarget}
                coverage={96.1}
            />
        );
        await userEvent.click(screen.getByRole('button', { name: /Show the details/ }));
        await screen.findByRole('dialog');

        expect(screen.queryByRole('button', { name: 'Show Gap words' })).toBeNull();
        await userEvent.click(screen.getByRole('button', { name: 'Change the target' }));
        expect(onChangeTarget).toHaveBeenCalledOnce();
        await expect.poll(() => screen.queryByRole('dialog')).toBeNull();
    });
});
