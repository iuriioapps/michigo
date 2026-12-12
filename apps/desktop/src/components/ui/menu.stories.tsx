import { ArrowRight, ChevronDown, Download, Ellipsis, Folder, Pencil, Trash2 } from 'lucide-react';

import { screen } from 'storybook/test';

import { settled } from '@/test/settled';

import preview from '../../../.storybook/preview';
import { Button } from './button';
import * as Menu from './menu';

const meta = preview.meta({ component: Menu.Popup });

// Menus portal out of the side-by-side panels, so each open story has a light and a dark twin.
function SourceMenu() {
    return (
        <Menu.Root defaultOpen>
            <Menu.Trigger render={<Button icon={32} aria-label="Source menu" />}>
                <Ellipsis aria-hidden />
            </Menu.Trigger>
            <Menu.Popup aria-label="Source menu" className="w-60">
                <Menu.Item>
                    <Pencil aria-hidden />
                    Rename
                </Menu.Item>
                <Menu.Item>
                    <Folder aria-hidden />
                    Move to group
                </Menu.Item>
                <Menu.Item>
                    <ArrowRight aria-hidden />
                    Move to another Project
                </Menu.Item>
                <Menu.Item disabled>
                    <Download aria-hidden />
                    Export words as CSV
                </Menu.Item>
                <Menu.Separator />
                <Menu.Item variant="danger">
                    <Trash2 aria-hidden />
                    Delete Source
                </Menu.Item>
            </Menu.Popup>
        </Menu.Root>
    );
}

function ScopeMenu() {
    return (
        <Menu.Root defaultOpen>
            <Menu.Trigger render={<Button size="sm" />}>
                <span className="text-muted">Scope</span>Whole Project
                <ChevronDown aria-hidden />
            </Menu.Trigger>
            <Menu.Popup aria-label="Scope" className="w-75">
                <Menu.RadioGroup defaultValue="project">
                    <Menu.RadioItem value="project">
                        Whole Project<Menu.Count>4,812 words</Menu.Count>
                    </Menu.RadioItem>
                    <Menu.Separator />
                    <Menu.Group>
                        <Menu.GroupLabel>Groups</Menu.GroupLabel>
                        <Menu.RadioItem value="volume">
                            <span lang="ja">旅のメモ</span>
                            <Menu.Count>8 Sources</Menu.Count>
                        </Menu.RadioItem>
                        <Menu.RadioItem value="season">
                            <span lang="ja">アニメ 第1期</span>
                            <Menu.Count>28 Sources</Menu.Count>
                        </Menu.RadioItem>
                    </Menu.Group>
                    <Menu.Group>
                        <Menu.GroupLabel>Ungrouped</Menu.GroupLabel>
                        <Menu.RadioItem value="episode">
                            <span lang="ja">第1話</span>
                            <Menu.Count>655 words</Menu.Count>
                        </Menu.RadioItem>
                    </Menu.Group>
                </Menu.RadioGroup>
            </Menu.Popup>
        </Menu.Root>
    );
}

const levels = [
    ['N5', '12', false],
    ['N4', '41', false],
    ['N3', '128', true],
    ['N2', '166', true],
    ['N1', '203', false]
] as const;

function LevelMenu() {
    return (
        <Menu.Root defaultOpen>
            <Menu.Trigger render={<Button size="sm" />}>
                <span className="text-muted">JLPT level:</span>N3, N2
                <ChevronDown aria-hidden />
            </Menu.Trigger>
            <Menu.Popup aria-label="JLPT level" className="w-60">
                {levels.map(([level, count, checked]) => (
                    <Menu.CheckboxItem key={level} defaultChecked={checked}>
                        {level}
                        <Menu.Count>{count}</Menu.Count>
                    </Menu.CheckboxItem>
                ))}
                <Menu.Separator />
                <Menu.CheckboxItem>
                    No level<Menu.Count>511</Menu.Count>
                </Menu.CheckboxItem>
            </Menu.Popup>
        </Menu.Root>
    );
}

export const Items = meta.story({ parameters: { themes: 'light' }, render: SourceMenu });

export const ItemsDark = meta.story({ parameters: { themes: 'dark' }, render: SourceMenu });

export const RadioItems = meta.story({ parameters: { themes: 'light' }, render: ScopeMenu });

export const RadioItemsDark = meta.story({ parameters: { themes: 'dark' }, render: ScopeMenu });

export const CheckboxItems = meta.story({ parameters: { themes: 'light' }, render: LevelMenu });

export const CheckboxItemsDark = meta.story({ parameters: { themes: 'dark' }, render: LevelMenu });

function RowMenu() {
    return (
        <Menu.Root defaultOpen>
            <Menu.Trigger render={<Button icon={32} aria-label="Menu for 第3話" />}>
                <Ellipsis aria-hidden />
            </Menu.Trigger>
            <Menu.Popup aria-label="Menu for 第3話" className="w-50">
                <Menu.Item>Rename</Menu.Item>
                <Menu.SubmenuRoot>
                    <Menu.SubmenuTrigger>Move to</Menu.SubmenuTrigger>
                    <Menu.Popup side="right" sideOffset={0} aria-label="Move to">
                        <Menu.Item disabled>Season 1</Menu.Item>
                        <Menu.Item>Season 2</Menu.Item>
                        <Menu.Item>Ungrouped</Menu.Item>
                    </Menu.Popup>
                </Menu.SubmenuRoot>
                <Menu.Separator />
                <Menu.Item variant="danger">Delete</Menu.Item>
            </Menu.Popup>
        </Menu.Root>
    );
}

/** A submenu open beside its trigger, as the Sources table's Move to. */
export const Submenu = meta.story({
    parameters: { themes: 'light' },
    render: RowMenu,
    play: async ({ userEvent }) => {
        await userEvent.click(await screen.findByRole('menuitem', { name: 'Move to' }));
        await settled(await screen.findByRole('menu', { name: 'Move to' }));
    }
});

export const SubmenuDark = meta.story({ ...Submenu.input, parameters: { themes: 'dark' } });
