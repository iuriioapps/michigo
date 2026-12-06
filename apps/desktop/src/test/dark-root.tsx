import type { Decorator } from '@storybook/react-vite';
import { useLayoutEffect, type ReactNode } from 'react';

function DarkRoot({ children }: { children: ReactNode }) {
    useLayoutEffect(() => {
        document.documentElement.classList.add('dark');

        return () => {
            document.documentElement.classList.remove('dark');
        };
    }, []);

    return children;
}

/**
 * The dark twin of an open popup story. A popup portals to `<body>`, outside the
 * preview's themed panel, so the root element carries the theme instead.
 */
export const darkRoot: Decorator = Story => (
    <DarkRoot>
        <Story />
    </DarkRoot>
);

/** The story parameters for the dark twin. */
export const dark = { parameters: { themes: 'dark' }, decorators: [darkRoot] };
