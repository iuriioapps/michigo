import addonA11y from '@storybook/addon-a11y';
import { definePreview } from '@storybook/react-vite';
import { useLayoutEffect, type ReactNode } from 'react';

import '../src/i18n';
import '../src/index.css';

// A popup portals to <body>, outside the themed panel, so a story in one theme themes the root too.
function ThemedRoot({ theme, children }: { theme: string; children: ReactNode }) {
    useLayoutEffect(() => {
        document.documentElement.classList.add(theme);

        return () => {
            document.documentElement.classList.remove(theme);
        };
    }, [theme]);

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

            return parameters.themes === undefined ? (
                panels
            ) : (
                <ThemedRoot theme={parameters.themes}>{panels}</ThemedRoot>
            );
        }
    ]
});
