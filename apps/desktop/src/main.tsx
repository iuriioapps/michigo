import { logUncaughtErrors } from '@michigo/log/renderer';
import { RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import './i18n';
import './index.css';
import { followMainErrors } from './lib/main-errors';
import { connectRpc, rpc } from './lib/rpc';
import { followStartup } from './lib/startup';
import { createAppRouter, createQueryClient } from './router';

// Only macOS hides the title bar, so only there does --titlebar-inset clear the window controls.
if (navigator.userAgent.includes('Macintosh')) {
    document.documentElement.dataset.platform = 'darwin';
}

connectRpc();
logUncaughtErrors(window, line => rpc.log.write(line));
void followMainErrors();
void followStartup();

const router = createAppRouter(createQueryClient());
const container = document.getElementById('root');

if (container === null) {
    throw new Error('Missing #root element in index.html');
}

createRoot(container).render(
    <StrictMode>
        <RouterProvider router={router} />
    </StrictMode>
);
