import { expect, fn, screen, within } from 'storybook/test';

import { settled } from '@/test/settled';

import preview from '../../../.storybook/preview';
import { Button } from '../ui/button';
import { ReadingOptions, ReadingOptionsPanel, type ReadingOptionsValues } from './reading-options';

const defaults: ReadingOptionsValues = {
    textSize: 1,
    font: 'mincho',
    lineSpacing: 'normal',
    colors: 'theme',
    customText: '#39322b',
    customBackground: '#e9f0e4',
    highlightUnknown: true,
    jlptColors: false,
    lineNumbers: false
};

const meta = preview.meta({
    component: ReadingOptions,
    args: {
        defaultOpen: true,
        values: defaults,
        defaults,
        jlptListActive: false,
        onChange: fn(),
        onReset: fn()
    },
    decorators: [Story => <div className="flex justify-end">{Story()}</div>]
});

const jlpt = {
    jlptListActive: true,
    values: {
        ...defaults,
        textSize: 1.2,
        lineSpacing: 'loose',
        colors: 'sepia',
        jlptColors: true,
        lineNumbers: true
    }
} as const;

// The popover portals out of the side-by-side panels, so each open story has a dark twin.
const light = { parameters: { themes: 'light' } } as const;

const custom = {
    jlptListActive: true,
    values: {
        ...defaults,
        textSize: 0.8,
        font: 'gothic',
        colors: 'custom',
        highlightUnknown: false
    }
} as const;

/** Defaults, no JLPT list active: Color by JLPT level is not offered and Reset is disabled. */
export const Defaults = meta.story({
    ...light,
    // "Line spacing" stays on one line beside its three pills (it wraps at the kit's 320 px).
    play: async ({ canvasElement }) => {
        const label = await within(canvasElement.ownerDocument.body).findByText('Line spacing');
        const row = label.parentElement!.getBoundingClientRect();
        const control = label.nextElementSibling!.getBoundingClientRect();
        const lineHeight = Number.parseFloat(getComputedStyle(label).lineHeight);

        await expect(label.getBoundingClientRect().height).toBeLessThan(lineHeight * 1.5);
        await expect(control.right).toBeLessThanOrEqual(row.right);
    }
});

export const DefaultsDark = meta.story({ parameters: { themes: 'dark' } });

/** A JLPT list is active with Color by JLPT level on, and changed values enable Reset. */
export const JlptColors = meta.story({ ...light, args: jlpt });

export const JlptColorsDark = meta.story({ parameters: { themes: 'dark' }, args: jlpt });

/** Custom colors, Gothic, at the smallest size. */
export const CustomColors = meta.story({ ...light, args: custom });

export const CustomColorsDark = meta.story({ parameters: { themes: 'dark' }, args: custom });

/** Opened from the Settings, General "Reader text" row. */
export const FromSettings = meta.story({
    ...light,
    args: { trigger: <Button size="sm">Reading options</Button> }
});

/** The options inline, without the popover. */
export const Inline = meta.story({
    render: args => (
        <div className="w-80">
            <ReadingOptionsPanel {...args} />
        </div>
    )
});

/** A custom color that is not a hex value yet: the field is marked invalid until it is one. */
export const InvalidHex = meta.story({
    ...light,
    args: custom,
    play: async ({ userEvent }) => {
        // The color picker beside it holds the same value; the text field is the textbox.
        const field = (await screen.findAllByRole('textbox')).find(
            input => input instanceof HTMLInputElement && input.value === '#39322b'
        )!;
        await userEvent.clear(field);
        await userEvent.type(field, '#39zz');
        await expect(field).toHaveAttribute('aria-invalid', 'true');
        await settled(screen.getByRole('dialog'));
    }
});
