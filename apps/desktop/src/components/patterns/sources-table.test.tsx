import { render, screen } from '@testing-library/react';
import { page, userEvent } from 'vitest/browser';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import '../../i18n';
import { SourcesTable, type SourcesTableProps } from './sources-table';

const source = (id: string, title: string) => ({
    id,
    title,
    format: 'Subtitles (SRT)',
    words: 642,
    unknown: 88,
    coverage: 91.2,
    target: 95,
    gapWords: 31
});

function renderTable(props: Partial<SourcesTableProps>) {
    return render(
        <SourcesTable
            className="h-96"
            groups={[
                {
                    id: 'g1',
                    name: 'Season 1',
                    collapsed: false,
                    words: 3120,
                    unknown: 702,
                    coverage: 88,
                    target: 95,
                    gapWords: 131,
                    sources: [source('s1', 'S01E01 冒険の終わり'), source('s2', 'S01E02 別に')]
                },
                {
                    id: 'g2',
                    name: 'Season 2',
                    collapsed: true,
                    words: 2644,
                    unknown: 655,
                    coverage: 85.1,
                    target: 95,
                    gapWords: 119,
                    sources: [source('s3', 'S02E01 北へ')]
                }
            ]}
            ungrouped={[source('s4', '原作 第1巻 第1話')]}
            onOpenSource={vi.fn<() => void>()}
            onCollapseChange={vi.fn<() => void>()}
            onMoveSource={vi.fn<() => void>()}
            onMoveGroup={vi.fn<() => void>()}
            onImportHere={vi.fn<() => void>()}
            onDropFiles={vi.fn<() => void>()}
            onRename={vi.fn<() => void>()}
            onDelete={vi.fn<() => void>()}
            {...props}
        />
    );
}

describe('SourcesTable', () => {
    // The fixed columns take 654 px; the Title column gets what is left of a window.
    beforeEach(async () => {
        await page.viewport(1280, 800);
    });

    it('reports a group the person collapses', async () => {
        const onCollapseChange = vi.fn<(id: string, collapsed: boolean) => void>();
        renderTable({ onCollapseChange });

        await userEvent.click(screen.getByRole('button', { name: 'Collapse Season 1' }));

        expect(onCollapseChange).toHaveBeenCalledWith('g1', true);
    });

    it('moves a Source to a group from its menu', async () => {
        const onMoveSource = vi.fn<(id: string, group: string | null, index: number) => void>();
        renderTable({ onMoveSource });

        await userEvent.click(screen.getByRole('button', { name: 'Menu for 原作 第1巻 第1話' }));
        await userEvent.click(await screen.findByRole('menuitem', { name: 'Move to' }));
        await userEvent.click(await screen.findByRole('menuitem', { name: 'Season 2' }));

        expect(onMoveSource).toHaveBeenCalledWith('s4', 'g2', 1);
    });

    it('opens a Source from its title', async () => {
        const onOpenSource = vi.fn<(id: string) => void>();
        renderTable({ onOpenSource });

        await userEvent.click(screen.getByRole('button', { name: 'S01E02 別に' }));

        expect(onOpenSource).toHaveBeenCalledWith('s2');
    });

    it('moves a Source dropped on a group row into that group', async () => {
        const onMoveSource = vi.fn<(id: string, group: string | null, index: number) => void>();
        renderTable({ onMoveSource });

        await userEvent.dragAndDrop(
            screen.getByRole('button', { name: 'Drag 原作 第1巻 第1話 to reorder' }),
            screen.getByText('Season 2')
        );

        expect(onMoveSource).toHaveBeenCalledWith('s4', 'g2', 1);
    });
});
