import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { screen } from 'storybook/test';

import { settled } from '@/test/settled';

import preview from '../../../.storybook/preview';
import { Button } from '@/components/ui/button';
import { NewProjectProvider, useNewProject } from './new-project-dialog';

function Trigger() {
    const open = useNewProject();

    return <Button onClick={open}>New Project</Button>;
}

// Create is a mutation.
const queryClient = new QueryClient();

const meta = preview.meta({
    render: () => (
        <QueryClientProvider client={queryClient}>
            <NewProjectProvider>
                <Trigger />
            </NewProjectProvider>
        </QueryClientProvider>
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
