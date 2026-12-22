import type { Project } from '@michigo/core/schemas';

import { createRpcContext } from '../rpc';
import { createMainErrors } from '../rpc/app';
import type { RpcContext } from '../rpc/base';
import { createStartup } from '../startup';
import { captureLogs } from './logs';

/** A context for the router, with stores that keep their data in memory. */
export function createTestContext(overrides: Partial<RpcContext> = {}): RpcContext {
    const projects: Project[] = [];

    return createRpcContext({
        log: captureLogs(),
        mainErrors: createMainErrors(),
        startup: createStartup(() => undefined),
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
                delete: async id => {
                    projects.splice(0, Infinity, ...projects.filter(project => project.id !== id));
                }
            }
        }),
        ...overrides
    });
}
