import { type RouterClient, os, type } from '@orpc/server';

import type { Stores } from './stores';

type Input<Method extends (input: never) => unknown> = Parameters<Method>[0];

/**
 * One procedure per store method. The inputs have a type and no schema: main has checked them, and
 * only main can reach this worker.
 */
export function createStorageRouter({ coverage, projects, settings, sources, words }: Stores) {
    return {
        coverage: {
            ofProject: os
                .input(type<Input<typeof coverage.ofProject>>())
                .handler(async ({ input }) => coverage.ofProject(input)),
            ofSource: os
                .input(type<Input<typeof coverage.ofSource>>())
                .handler(async ({ input }) => coverage.ofSource(input)),
            inProject: os
                .input(type<Input<typeof coverage.inProject>>())
                .handler(async ({ input }) => coverage.inProject(input)),
            setOptions: os
                .input(type<Input<typeof coverage.setOptions>>())
                .handler(async ({ input }) => coverage.setOptions(input))
        },
        projects: {
            list: os.handler(async () => projects.list()),
            create: os
                .input(type<Input<typeof projects.create>>())
                .handler(async ({ input }) => projects.create(input)),
            rename: os
                .input(type<Input<typeof projects.rename>>())
                .handler(async ({ input }) => projects.rename(input)),
            delete: os
                .input(type<Input<typeof projects.delete>>())
                .handler(async ({ input }) => projects.delete(input)),
            untouchedWords: os
                .input(type<Input<typeof projects.untouchedWords>>())
                .handler(async ({ input }) => projects.untouchedWords(input))
        },
        settings: {
            get: os.handler(async () => settings.get()),
            set: os
                .input(type<Input<typeof settings.set>>())
                .handler(async ({ input }) => settings.set(input))
        },
        sources: {
            create: os
                .input(type<Input<typeof sources.create>>())
                .handler(async ({ input }) => sources.create(input)),
            list: os
                .input(type<Input<typeof sources.list>>())
                .handler(async ({ input }) => sources.list(input)),
            read: os
                .input(type<Input<typeof sources.read>>())
                .handler(async ({ input }) => sources.read(input))
        },
        words: {
            get: os
                .input(type<Input<typeof words.get>>())
                .handler(async ({ input }) => words.get(input)),
            knownIn: os
                .input(type<Input<typeof words.knownIn>>())
                .handler(async ({ input }) => words.knownIn(input)),
            setKnown: os
                .input(type<Input<typeof words.setKnown>>())
                .handler(async ({ input }) => words.setKnown(input)),
            userWords: os.handler(async () => words.userWords())
        }
    };
}

export type StorageRouterClient = RouterClient<ReturnType<typeof createStorageRouter>>;
