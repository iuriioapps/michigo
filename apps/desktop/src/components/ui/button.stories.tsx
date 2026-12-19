import { ChevronDown, Download, Ellipsis, Filter, Play, Plus, Type } from 'lucide-react';
import { expect, fn } from 'storybook/test';

import preview from '../../../.storybook/preview';
import { Badge } from './badge';
import { Button, type ButtonVariant } from './button';

const meta = preview.meta({
    component: Button,
    args: { children: 'New Project', onClick: fn() }
});

const variants: ButtonVariant[] = [
    'default',
    'primary',
    'ghost',
    'danger',
    'quiet',
    'quiet-danger'
];

// Each row is one variant in its rest, disabled and open states; hover, active and focus are live.
export const Variants = meta.story({
    render: () => (
        <div className="grid grid-cols-[repeat(3,max-content)] items-center gap-3">
            {variants.map(variant => (
                <div key={variant} className="contents">
                    <Button variant={variant}>
                        {variant.endsWith('danger') ? 'Delete Project' : 'New Project'}
                    </Button>
                    <Button variant={variant} disabled>
                        Disabled
                    </Button>
                    {variant.endsWith('danger') ? (
                        <span />
                    ) : (
                        <Button variant={variant} data-popup-open="" aria-expanded>
                            More
                            <ChevronDown aria-hidden />
                        </Button>
                    )}
                </div>
            ))}
        </div>
    )
});

export const Small = meta.story({
    render: () => (
        <div className="flex gap-3">
            <Button size="sm">
                <Download aria-hidden />
                Export CSV
            </Button>
            <Button size="sm" variant="primary">
                Mark Known
            </Button>
            <Button size="sm" data-popup-open="" aria-expanded>
                <span className="text-muted">Scope</span>
                Whole Project
                <ChevronDown aria-hidden />
            </Button>
        </div>
    )
});

export const Icons = meta.story({
    render: () => (
        <div className="flex items-center gap-3">
            <Button variant="ghost" icon={24} aria-label="New Project">
                <Plus aria-hidden />
            </Button>
            <Button variant="ghost" icon={28} aria-label="Play 魔法">
                <Play aria-hidden />
            </Button>
            <Button icon={28} aria-label="Play sentence">
                <Play aria-hidden />
            </Button>
            <Button icon={32} aria-label="Reading options">
                <Type aria-hidden />
            </Button>
            <Button icon={32} aria-label="Source menu" data-popup-open="" aria-expanded>
                <Ellipsis aria-hidden />
            </Button>
            <Button variant="ghost" icon={28} aria-label="Play ネイラ" disabled>
                <Play aria-hidden />
            </Button>
        </div>
    )
});

export const WithBadge = meta.story({
    render: () => (
        <div className="flex gap-3">
            <Button size="sm">
                <Filter aria-hidden />
                Filter
                <Badge tone="muted">
                    1<span className="sr-only"> active</span>
                </Badge>
            </Button>
            <Button size="sm">
                Add to Card Queue
                <Badge aria-hidden>3</Badge>
            </Button>
            <Button size="sm" aria-disabled>
                Add to Card Queue
                <Badge aria-hidden>3</Badge>
            </Button>
        </div>
    )
});

export const Focused = meta.story({
    // One theme per story: a tab reaches only the first copy of the button.
    parameters: { themes: 'light' },
    play: async ({ canvas, userEvent }) => {
        await userEvent.tab();
        await expect(canvas.getByRole('button', { name: 'New Project' })).toHaveFocus();
    }
});

export const FocusedDark = meta.story({ ...Focused.input, parameters: { themes: 'dark' } });
