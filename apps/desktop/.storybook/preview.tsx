import addonA11y from '@storybook/addon-a11y';
import { definePreview } from '@storybook/react-vite';
import { useLayoutEffect, type ReactNode } from 'react';

import '../src/i18n';
import '../src/index.css';

// A popup portals to <body>, outside the themed panel, so a dark story themes the root too.
function DarkRoot({ children }: { children: ReactNode }) {
    useLayoutEffect(() => {
        document.documentElement.classList.add('dark');

        return () => {
            document.documentElement.classList.remove('dark');
        };
    }, []);

    return children;
}

export default definePreview({
    addons: [addonA11y()],
    parameters: {
        layout: 'fullscreen',
        // A serious or critical violation fails the story's test, contrast included.
        a11y: { test: 'error' }
    },
    decorators: [
        // Light and dark side by side, so every story checks both themes. A modal
        // story sets `themes` to one theme, because two modals cannot be open at once.
        (Story, { parameters }) => {
            const themes: readonly string[] =
                parameters.themes === undefined ? ['light', 'dark'] : [parameters.themes];

            const panels = (
                <div className="grid min-h-screen auto-cols-fr grid-flow-col">
                    {themes.map(theme => (
                        <div key={theme} className={`${theme} bg-base p-6 text-body`}>
                            <Story />
                        </div>
                    ))}
                </div>
            );

            return parameters.themes === 'dark' ? <DarkRoot>{panels}</DarkRoot> : panels;
        }
    ]
});
