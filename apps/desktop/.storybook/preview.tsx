import addonA11y from '@storybook/addon-a11y';
import { definePreview } from '@storybook/react-vite';

import '../src/i18n';
import '../src/index.css';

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

            return (
                <div className="grid min-h-screen auto-cols-fr grid-flow-col">
                    {themes.map(theme => (
                        <div key={theme} className={`${theme} bg-background p-6 text-foreground`}>
                            <Story />
                        </div>
                    ))}
                </div>
            );
        }
    ]
});
