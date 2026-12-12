import { ORPCError } from '@orpc/client';
import { screen, within } from '@testing-library/react';
import { userEvent } from 'vitest/browser';

import { createApiStub, renderRoute, runtimeInfo } from './render';

export const projectNames = ['Frieren', '葬送のフリーレン'];

/** What the stub puts on screen: names, ids, a name's initial on the rail, runtime info. */
export const stubText = [
    ...projectNames,
    ...projectNames.map(name => name.slice(0, 1).toUpperCase()),
    ...projectNames.map((_name, index) => `project-${String(index)}`),
    runtimeInfo.platform,
    ...runtimeInfo.modules.map(module => module.name)
];

function api() {
    return createApiStub({}, projectNames);
}

/** Waits for the enter transition, so axe reads the colors at full opacity. */
async function settled(element: Element) {
    await Promise.all(
        element.getAnimations({ subtree: true }).map(async animation => animation.finished)
    );
}

async function show(path: string, heading: RegExp) {
    renderRoute(path, api());
    await screen.findByRole('heading', { name: heading, level: 1 });
}

/** Every screen and screen state, each rendered and settled. A new one adds a row here. */
export const screens: [name: string, render: () => Promise<void>][] = [
    [
        'the Projects page',
        async () => {
            await show('/', /Projects/);
            await screen.findAllByText(projectNames[0] ?? '');
        }
    ],
    [
        'the New project dialog',
        async () => {
            await show('/', /Projects/);
            await userEvent.click(
                within(screen.getByRole('main')).getByRole('button', { name: /New project/ })
            );
            await settled(await screen.findByRole('dialog'));
        }
    ],
    [
        'the collapsed sidebar',
        async () => {
            await show('/', /Projects/);
            await userEvent.click(screen.getByRole('button', { name: /Collapse sidebar/ }));
            await screen.findByRole('button', { name: /Expand sidebar/ });
        }
    ],
    ['the Word Bank', () => show('/words', /Word Bank/)],
    ['Lists', () => show('/lists', /Lists/)],
    ['the Card queue', () => show('/queue', /Card queue/)],
    ['a project', () => show('/projects/project-0', /Frieren/)],
    ['a missing project', () => show('/projects/missing', /Project not found/)],
    ['a missing page', () => show('/no-such-page', /Page not found/)],
    [
        'Settings',
        async () => {
            renderRoute('/settings', api());
            await screen.findByText('@michigo/vocab');
        }
    ],
    [
        'a failed call',
        async () => {
            renderRoute(
                '/settings',
                createApiStub({
                    app: {
                        ...createApiStub().app,
                        info: () => Promise.reject(new ORPCError('INTERNAL_SERVER_ERROR'))
                    }
                })
            );
            await screen.findByText(/INTERNAL_SERVER_ERROR/);
        }
    ]
];
