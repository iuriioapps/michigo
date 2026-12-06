import { Type } from 'lucide-react';
import { useId } from 'react';

import preview from '../../../.storybook/preview';
import { dark } from '../../test/dark-root';
import { Button } from './button';
import { Kbd } from './kbd';
import * as Tooltip from './tooltip';

const meta = preview.meta({ component: Tooltip.Popup });

// Tooltips portal out of the side-by-side panels, so each open story has a light and a dark twin.
function IconButton() {
    return (
        <Tooltip.Root defaultOpen>
            <Tooltip.Trigger render={<Button icon={32} aria-label="Reading options" />}>
                <Type aria-hidden />
            </Tooltip.Trigger>
            <Tooltip.Popup side="right">
                Reading options<Kbd>O</Kbd>
            </Tooltip.Popup>
        </Tooltip.Root>
    );
}

// A disabled button cannot take focus, so a focusable wrapper is the trigger and reads out the reason.
function DisabledControl() {
    const id = useId();

    return (
        <Tooltip.Root defaultOpen>
            <Tooltip.Trigger
                render={
                    // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- the disabled button cannot take focus, so its wrapper does
                    <span tabIndex={0} aria-describedby={id} className="inline-flex rounded-md" />
                }
            >
                <Button size="sm" disabled>
                    Add to Card Queue
                </Button>
            </Tooltip.Trigger>
            <Tooltip.Popup id={id} side="right">
                Turn on Anki in Settings to use the Card Queue.
            </Tooltip.Popup>
        </Tooltip.Root>
    );
}

export const Default = meta.story({ parameters: { themes: 'light' }, render: IconButton });

export const DefaultDark = meta.story({ ...dark, render: IconButton });

export const OnDisabled = meta.story({ parameters: { themes: 'light' }, render: DisabledControl });

export const OnDisabledDark = meta.story({ ...dark, render: DisabledControl });
