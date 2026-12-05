import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';

import { Button } from './button';
import { Dialog, DialogBody, DialogFooter } from './dialog';

const meta = {
    component: Dialog,
    args: {
        open: true,
        onClose: fn(),
        title: 'Delete 葬送のフリーレン?',
        children: (
            <>
                <DialogBody>The Project and its 28 Sources are removed.</DialogBody>
                <DialogFooter>
                    <Button variant="outline">Cancel</Button>
                    <Button>Delete</Button>
                </DialogFooter>
            </>
        )
    }
} satisfies Meta<typeof Dialog>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Light: Story = { parameters: { themes: 'light' } };

export const Dark: Story = { parameters: { themes: 'dark' } };
