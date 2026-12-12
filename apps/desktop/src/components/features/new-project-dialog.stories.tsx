import { screen } from 'storybook/test';

import { settled } from '@/test/settled';

import preview from '../../../.storybook/preview';
import { Button } from '@/components/ui/button';
import { NewProjectProvider, useNewProject } from './new-project-dialog';

function Trigger() {
    const open = useNewProject();

    return <Button onClick={open}>New Project</Button>;
}

const meta = preview.meta({
    render: () => (
        <NewProjectProvider>
            <Trigger />
        </NewProjectProvider>
    )
});

export const Light = meta.story({
    parameters: { themes: 'light' },
    play: async ({ canvas, userEvent }) => {
        await userEvent.click(canvas.getByRole('button', { name: 'New Project' }));
        await settled(await screen.findByRole('dialog'));
    }
});

export const Dark = meta.story({ ...Light.input, parameters: { themes: 'dark' } });
