import preview from '../../../.storybook/preview';
import { createToastManager, Toaster } from './toast';

const meta = preview.meta({ component: Toaster });

function withToasts(add: (manager: ReturnType<typeof createToastManager>) => void) {
    const manager = createToastManager();

    add(manager);

    return () => <Toaster toastManager={manager} />;
}

const toasts = (manager: ReturnType<typeof createToastManager>) => {
    manager.add({
        description: 'An update for JMdict is available.',
        timeout: 0,
        actionProps: { children: 'Settings' }
    });
    manager.add({ type: 'success', description: 'JMdict is installed.', timeout: 0 });
    manager.add({
        type: 'error',
        description: 'The OS voice failed. Michigo tried the next Audio Source.',
        timeout: 0
    });
    manager.add({
        type: 'loading',
        title: 'Recounting 28 Sources',
        timeout: 0,
        data: { progress: 43, progressLabel: 'Recounting' }
    });
};

export const Light = meta.story({ parameters: { themes: 'light' }, render: withToasts(toasts) });

export const Dark = meta.story({ parameters: { themes: 'dark' }, render: withToasts(toasts) });
