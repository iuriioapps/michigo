import preview from '../../../.storybook/preview';
import * as Menu from './menu';
import { SplitButton } from './split-button';

const noteTypes = (
    <Menu.Popup aria-label="Note type" align="end" className="w-55">
        <Menu.RadioGroup defaultValue="expression">
            <Menu.Group>
                <Menu.GroupLabel>Note type</Menu.GroupLabel>
                <Menu.RadioItem value="expression">Expression note</Menu.RadioItem>
                <Menu.RadioItem value="reading">Reading note</Menu.RadioItem>
            </Menu.Group>
        </Menu.RadioGroup>
    </Menu.Popup>
);

const meta = preview.meta({
    component: SplitButton,
    args: { variant: 'primary', children: 'Send all', menuLabel: 'Note type', menu: noteTypes }
});

// Rest and disabled for both variants; hover and focus of each half are live.
export const States = meta.story({
    render: args => (
        <div className="flex flex-wrap items-center gap-4">
            <SplitButton {...args} />
            <SplitButton {...args} disabled />
            <SplitButton {...args} variant="default" size="sm" menuLabel="Choose a Word List">
                Add to Word List
            </SplitButton>
        </div>
    )
});

// The menu portals out of the side-by-side panels, so the open state has a light and a dark twin.
export const Open = meta.story({ args: { defaultOpen: true }, parameters: { themes: 'light' } });

export const OpenDark = meta.story({ parameters: { themes: 'dark' }, args: { defaultOpen: true } });

/** The default variant open, as Add to Word List in the selection bar. */
export const OpenDefault = meta.story({
    parameters: { themes: 'light' },
    args: {
        variant: 'default',
        size: 'sm',
        children: 'Add to Word List',
        menuLabel: 'Choose a Word List',
        defaultOpen: true
    }
});

export const OpenDefaultDark = meta.story({
    ...OpenDefault.input,
    parameters: { themes: 'dark' }
});
