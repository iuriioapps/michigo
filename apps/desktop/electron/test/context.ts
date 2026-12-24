import {
    DEFAULT_SETTINGS,
    type Project,
    type Settings,
    type TokenizerState
} from '@michigo/core/schemas';

import { createRpcContext } from '../rpc';
import { createMainErrors } from '../rpc/app';
import type { RpcContext } from '../rpc/base';
import { createStartup } from '../startup';
import { createStateStream } from '../state-stream';
import { captureLogs } from './logs';

/** A context for the router, with stores that keep their data in memory. */
export function createTestContext(overrides: Partial<RpcContext> = {}): RpcContext {
    const projects: Project[] = [];
    let settings: Settings = DEFAULT_SETTINGS;

    return createRpcContext({
        log: captureLogs(),
        logTail: async () => [],
        mainErrors: createMainErrors(),
        startup: createStartup(() => undefined),
        tokenizerSetup: {
            ...createStateStream<TokenizerState>({ state: 'ready' }),
            start: async () => undefined,
            stop: async () => undefined,
            installed: () => undefined
        },
        manifest: {
            info: async () => ({ url: 'https://example.org/', own: true, items: [] }),
            archiveUrls: async () => []
        },
        applyTheme: () => undefined,
        dataDir: '/data',
        stores: () => ({
            projects: {
                list: async () => [...projects],
                create: async ({ name }) => {
                    const project = {
                        id: crypto.randomUUID(),
                        name,
                        createdAt: Temporal.Now.instant().epochMilliseconds
                    };
                    projects.push(project);

                    return project;
                },
                rename: async ({ id, name }) => {
                    const project = projects.find(candidate => candidate.id === id);
                    if (project !== undefined) {
                        project.name = name;
                    }
                },
                delete: async id => {
                    projects.splice(0, Infinity, ...projects.filter(project => project.id !== id));
                }
            },
            settings: {
                get: async () => settings,
                set: async changes => {
                    settings = { ...settings, ...changes };
                }
            }
        }),
        ...overrides
    });
}
