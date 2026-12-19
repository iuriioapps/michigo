import type { Project, RuntimeInfo } from '@michigo/core/schemas';
import { type Client, type ClientContext, type ClientLink, EventPublisher } from '@orpc/client';
import { RouterProvider, createMemoryHistory } from '@tanstack/react-router';
import { render } from '@testing-library/react';

// Loaded here, as main.tsx does.
import '../i18n';
import { followMainErrors } from '../lib/main-errors';
import { type RpcClient, setRpcLink } from '../lib/rpc';
import { createAppRouter, createQueryClient } from '../router';

/** The data folder the stub reports. */
export const dataPath = '/Users/learner/Library/Application Support/Michigo';

export const runtimeInfo: RuntimeInfo = {
    app: 'Michigo',
    version: '1.0.0',
    node: '24.21.0',
    platform: 'darwin-x64',
    electron: '44.4.5',
    modules: [
        { name: '@michigo/vocab', version: '1.0.0', status: 'scaffold' },
        { name: '@michigo/anki', version: '1.0.0', status: 'scaffold' }
    ]
};

type Stub<T> = {
    readonly [K in keyof T]: T[K] extends Client<
        infer _Context,
        infer Input,
        infer Output,
        infer _Error
    >
        ? (input: Input, options: { signal?: AbortSignal }) => Promise<Streamed<Output>>
        : Stub<T[K]>;
};

// A stub streams with any async iterator, not only oRPC's own class.
type Streamed<Output> =
    Output extends AsyncIterable<infer Value>
        ? AsyncIterator<Value> & AsyncIterable<Value>
        : Output;

/** Every procedure of the contract as a plain function, so a missing one fails to compile. */
export type ApiStub = Stub<RpcClient>;

/**
 * A stand-in for the main process. The projects namespace keeps a real array, so
 * `create` affects the next `list`.
 */
export function createApiStub(overrides: Partial<ApiStub> = {}): ApiStub {
    const projects: Project[] = [];

    const add = (name: string): Project => {
        const project: Project = {
            id: `project-${String(projects.length)}`,
            name,
            // 2026-09-25T00:00:00Z
            createdAt: 1_790_294_400_000
        };

        projects.push(project);

        return project;
    };

    return {
        app: {
            info: () => Promise.resolve(runtimeInfo),
            // A stream that never yields: main reports no error unless a test publishes one.
            errors: () =>
                Promise.resolve(new EventPublisher<{ error: string }>().subscribe('error'))
        },
        folders: {
            data: () => Promise.resolve({ path: dataPath }),
            showData: () => Promise.resolve(),
            showLogs: () => Promise.resolve(),
            choose: () => Promise.resolve({ path: '/Backups/Michigo' })
        },
        projects: {
            list: () => Promise.resolve([...projects]),
            create: input => Promise.resolve(add(input.name))
        },
        log: { write: () => Promise.resolve() },
        ...overrides
    };
}

// Calls the stub function at the procedure's path, in place of the port to main.
function linkTo(api: ApiStub): ClientLink<ClientContext> {
    return {
        call: async (path, input, options) => {
            let procedure: unknown = api;

            for (const key of path) {
                procedure =
                    typeof procedure === 'object' && procedure !== null
                        ? Reflect.get(procedure, key)
                        : undefined;
            }
            if (typeof procedure !== 'function') {
                throw new Error(`The stub has no ${path.join('.')}`);
            }
            const output: unknown = await Reflect.apply(procedure, undefined, [
                input,
                { signal: options.signal }
            ]);

            return output;
        }
    };
}

/**
 * The renderer only talks to main through the oRPC client, so the whole UI is
 * testable by pointing it at a stub. No Electron process is started.
 *
 * Memory history, where the app uses hash history: tests need no URL. The
 * router and its QueryClient come from the app's own factory, and are returned
 * so a test can check what was invalidated or navigate.
 */
// The stream of the previous test, which main.tsx would never stop.
let stopMainErrors: (() => Promise<void>) | undefined;

export function renderRoute(path: string, api: ApiStub = createApiStub()) {
    setRpcLink(linkTo(api));
    void stopMainErrors?.();
    stopMainErrors = followMainErrors();

    const queryClient = createQueryClient();
    const router = createAppRouter(queryClient, createMemoryHistory({ initialEntries: [path] }));

    return { ...render(<RouterProvider router={router} />), queryClient, router };
}
