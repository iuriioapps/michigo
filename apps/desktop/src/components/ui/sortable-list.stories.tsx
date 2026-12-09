import { useState } from 'react';
import { expect, fn, screen } from 'storybook/test';

import preview from '../../../.storybook/preview';
import { DragHandle, DragPreview } from './drag-handle';
import { TextLink } from './link';
import * as Menu from './menu';
import { SortableList, type SortableItem } from './sortable-list';
import { Switch } from './switch';
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from './table';

const meta = preview.meta({ component: SortableList });

const setup = 'text-sm text-muted';

const sources: SortableItem[] = [
    {
        id: 'recorded',
        label: 'Recorded words',
        on: true,
        cells: [
            'Recorded words (Tofugu)',
            <span key="setup" className={setup}>
                Downloaded, 312 MB
            </span>,
            <TextLink key="terms" href="#terms">
                CC BY-SA 4.0
            </TextLink>
        ]
    },
    {
        id: 'os',
        label: 'OS voice',
        on: true,
        cells: [
            'OS voice',
            <span key="setup" className={setup}>
                Kyoko (ja-JP)
            </span>,
            <span key="terms" className={setup}>
                Built in
            </span>
        ]
    },
    {
        id: 'pod',
        label: 'JapanesePod101',
        on: true,
        cells: [
            'JapanesePod101',
            <span key="setup" className={setup}>
                Online
            </span>,
            <TextLink key="terms" href="#terms">
                Terms of use
            </TextLink>
        ]
    },
    {
        id: 'azure',
        label: 'Azure Speech',
        on: false,
        cells: [
            'Azure Speech',
            <span key="setup" className={setup}>
                No key
            </span>,
            <TextLink key="terms" href="#terms">
                Terms of use
            </TextLink>
        ]
    }
];

// A live list: drag a row by its grip, or use Move up and Move down in its menu.
function AudioSources() {
    const [items, setItems] = useState(sources);

    return (
        <SortableList
            columns={['Audio Source', 'Setup', 'Terms']}
            items={items}
            onMove={(from, to) => {
                const next = [...items];
                next.splice(to, 0, ...next.splice(from, 1));
                setItems(next);
            }}
            onToggle={(id, on) =>
                setItems(items.map(item => (item.id === id ? { ...item, on } : item)))
            }
            renderMenu={item => (item.id === 'azure' ? <Menu.Item>Enter key</Menu.Item> : null)}
        />
    );
}

export const Idle = meta.story({ render: AudioSources });

// A row whose switch cannot turn on, such as the System voice on a system without one.
export const UnavailableRow = meta.story({
    render: () => (
        <SortableList
            density="compact"
            columns={['Audio Source', 'Setup']}
            items={[
                {
                    id: 'os',
                    label: 'System voice',
                    on: false,
                    toggleDisabled: true,
                    cells: ['System voice', 'Not available']
                },
                {
                    id: 'polly',
                    label: 'AWS Polly',
                    on: true,
                    cells: ['AWS Polly', 'ap-northeast-1']
                }
            ]}
            onMove={fn()}
            onToggle={fn()}
        />
    )
});

// The look while JapanesePod101 is in flight and would land under Recorded words.
// The faded row is a placeholder whose name travels in the preview, so contrast skips its cells.
export const Dragging = meta.story({
    parameters: {
        a11y: {
            config: { rules: [{ id: 'color-contrast', selector: ':not([data-dragging] > td)' }] }
        }
    },
    render: () => (
        <div className="relative">
            <Table>
                <TableHead>
                    <tr>
                        <TableHeaderCell className="w-11">
                            <span className="sr-only">Order</span>
                        </TableHeaderCell>
                        <TableHeaderCell className="w-14">On</TableHeaderCell>
                        <TableHeaderCell>Audio Source</TableHeaderCell>
                    </tr>
                </TableHead>
                <TableBody>
                    {sources.slice(0, 3).map((item, index) => (
                        <TableRow
                            key={item.id}
                            data-edge={index === 0 ? 'bottom' : undefined}
                            data-dragging={index === 2 ? '' : undefined}
                        >
                            <TableCell>
                                <DragHandle
                                    aria-label={`Reorder ${item.label}`}
                                    data-dragging={index === 2 ? '' : undefined}
                                />
                            </TableCell>
                            <TableCell>
                                <Switch defaultChecked aria-label={`${item.label} on`} />
                            </TableCell>
                            <TableCell>{item.label}</TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
            <DragPreview className="absolute top-18.5 left-24">JapanesePod101</DragPreview>
        </div>
    )
});

const dictionaries: SortableItem[] = ['JMdict', 'JMnedict', 'Daijirin', 'KANJIDIC2'].map(name => ({
    id: name,
    label: name,
    cells: [name]
}));

const pitch: SortableItem[] = ['NHK accent dictionary', 'UniDic'].map(name => ({
    id: name,
    label: name,
    cells: [name]
}));

function Reorderable({ title, initial }: { title: string; initial: SortableItem[] }) {
    const [items, setItems] = useState(initial);

    return (
        <SortableList
            columns={[title]}
            items={items}
            onMove={(from, to) => {
                const next = [...items];
                next.splice(to, 0, ...next.splice(from, 1));
                setItems(next);
            }}
        />
    );
}

// Two lists in one scroll box, as on Reference data: a drag near either edge scrolls the box.
export const TwoListsInOneScrollBox = meta.story({
    render: () => (
        // A scroll box takes focus so the keyboard can scroll it. A named group, not a region,
        // because the light and dark copies of the story would repeat one landmark.
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex, jsx-a11y/prefer-tag-over-role -- see above
        <div role="group" className="max-h-48 overflow-auto" tabIndex={0} aria-label="Reference">
            <Reorderable title="Dictionary" initial={dictionaries} />
            <Reorderable title="Pitch dictionary" initial={pitch} />
        </div>
    )
});

// A row that keeps its place: no handle, and its menu has no Move items.
export const FixedRow = meta.story({
    render: () => (
        <SortableList
            columns={['Frequency rank']}
            items={[
                {
                    id: 'jiten',
                    label: 'Jiten global list',
                    cells: ['Jiten global list'],
                    canMove: false
                },
                { id: 'bccwj', label: 'BCCWJ', cells: ['BCCWJ'] }
            ]}
            onMove={fn()}
            renderMenu={() => <Menu.Item>Remove</Menu.Item>}
        />
    )
});

// The menu of the last row: Move down is disabled there.
function MenuOpen() {
    return (
        <SortableList
            columns={['Audio Source', 'Setup', 'Terms']}
            items={sources}
            onMove={fn()}
            onToggle={fn()}
            renderMenu={() => <Menu.Item>Enter key</Menu.Item>}
        />
    );
}

export const RowMenu = meta.story({
    parameters: { themes: 'light' },
    render: MenuOpen,
    play: async ({ canvas, userEvent }) => {
        await userEvent.click(canvas.getByRole('button', { name: 'Reorder Azure Speech' }));
        await expect(await screen.findByRole('menuitem', { name: 'Move down' })).toHaveAttribute(
            'aria-disabled',
            'true'
        );
    }
});

export const RowMenuDark = meta.story({ ...RowMenu.input, parameters: { themes: 'dark' } });
