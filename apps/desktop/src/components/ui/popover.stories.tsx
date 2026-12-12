import { ChevronDown } from 'lucide-react';

import preview from '../../../.storybook/preview';
import { Button } from './button';
import { Input } from './input';
import { TextLink } from './link';
import { Meta } from './meta';
import * as Popover from './popover';

const meta = preview.meta({ component: Popover.Popup });

// Popups portal out of the side-by-side panels, so each open story has a light and a dark twin.
function FilterValue() {
    return (
        <Popover.Root defaultOpen>
            <Popover.Trigger render={<Button size="sm" />}>
                <span className="text-muted">Frequency rank:</span>1 to 5,000
                <ChevronDown aria-hidden />
            </Popover.Trigger>
            <Popover.Popup aria-label="Frequency rank" className="w-[300px]">
                <div className="flex gap-3">
                    <Input aria-label="From" defaultValue="1" />
                    <Input aria-label="To" defaultValue="5,000" />
                </div>
                <span className="text-[13px] text-muted">
                    Ranks come from the active frequency list.
                </span>
            </Popover.Popup>
        </Popover.Root>
    );
}

function GrammarPattern() {
    return (
        <Popover.Root defaultOpen>
            <Popover.Trigger
                lang="ja"
                className="cursor-pointer font-read text-[20px]/[1.6] text-heading"
            >
                てしまって
            </Popover.Trigger>
            <Popover.Popup size="compact" aria-label="Grammar Pattern" className="w-[300px]">
                <div className="flex items-baseline gap-2">
                    <span lang="ja" className="font-medium text-heading">
                        〜てしまう
                    </span>
                    <Meta>Grammar Pattern</Meta>
                </div>
                <span className="text-[13px]">An action that is completed, often with regret.</span>
                <span className="text-[13px] text-muted">
                    Here: <span lang="ja">遅れて しまった</span> (past)
                </span>
                <div className="flex items-center gap-2">
                    <Button size="sm">Mark Known</Button>
                    <TextLink size="sm" href="#g" className="ml-auto">
                        Show in the Grammar tab
                    </TextLink>
                </div>
            </Popover.Popup>
        </Popover.Root>
    );
}

export const Default = meta.story({ parameters: { themes: 'light' }, render: FilterValue });

export const DefaultDark = meta.story({ parameters: { themes: 'dark' }, render: FilterValue });

export const Compact = meta.story({ parameters: { themes: 'light' }, render: GrammarPattern });

export const CompactDark = meta.story({ parameters: { themes: 'dark' }, render: GrammarPattern });
