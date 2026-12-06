import { Type } from 'lucide-react';
import { useId } from 'react';

import preview from '../../../.storybook/preview';
import { Button } from './button';
import { Kbd } from './kbd';
import * as Tooltip from './tooltip';

const meta = preview.meta({ component: Tooltip.Popup });

// Tooltips portal out of the side-by-side panels, so each open story has a light and a dark twin.
function IconButton() {
    return (
        <Tooltip.Root defaultOpen>
            <Tooltip.Trigger
                render={<Button icon={32} aria-label="Reading options" aria-keyshortcuts="O" />}
            >
                <Type aria-hidden />
            </Tooltip.Trigger>
            <Tooltip.Popup side="right">
                Reading options<Kbd>O</Kbd>
            </Tooltip.Popup>
        </Tooltip.Root>
    );
}

// The disabled control keeps its focus, so a keyboard user reaches the reason too.
function DisabledControl() {
    const id = useId();

    return (
        <Tooltip.Root defaultOpen>
            <Tooltip.Trigger render={<Button size="sm" aria-disabled aria-describedby={id} />}>
                Add to Card Queue
            </Tooltip.Trigger>
            <span id={id} className="sr-only">
                Turn on Anki in Settings to use the Card Queue.
            </span>
            <Tooltip.Popup side="right">
                Turn on Anki in Settings to use the Card Queue.
            </Tooltip.Popup>
        </Tooltip.Root>
    );
}

export const Default = meta.story({ parameters: { themes: 'light' }, render: IconButton });

export const DefaultDark = meta.story({ parameters: { themes: 'dark' }, render: IconButton });

export const OnDisabled = meta.story({ parameters: { themes: 'light' }, render: DisabledControl });

export const OnDisabledDark = meta.story({
    parameters: { themes: 'dark' },
    render: DisabledControl
});
