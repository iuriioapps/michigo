import { type RouterClient, os, type } from '@orpc/server';

import type { Stores } from './stores';

type Input<Method extends (input: never) => unknown> = Parameters<Method>[0];

/**
 * One procedure per store method. The inputs have a type and no schema: main has checked them, and
 * only main can reach this worker.
 */
export function createStorageRouter({
    coverage,
    groups,
    projects,
    settings,
    snapshots,
    sources,
    words
}: Stores) {
    return {
        coverage: {
            ofProject: os
                .input(type<Input<typeof coverage.ofProject>>())
                .handler(async ({ input }) => coverage.ofProject(input)),
            ofSource: os
                .input(type<Input<typeof coverage.ofSource>>())
                .handler(async ({ input }) => coverage.ofSource(input)),
            ofGroup: os
                .input(type<Input<typeof coverage.ofGroup>>())
                .handler(async ({ input }) => coverage.ofGroup(input)),
            inProject: os
                .input(type<Input<typeof coverage.inProject>>())
                .handler(async ({ input }) => coverage.inProject(input)),
            setOptions: os
                .input(type<Input<typeof coverage.setOptions>>())
                .handler(async ({ input }) => coverage.setOptions(input))
        },
        groups: {
            list: os
                .input(type<Input<typeof groups.list>>())
                .handler(async ({ input }) => groups.list(input)),
            create: os
                .input(type<Input<typeof groups.create>>())
                .handler(async ({ input }) => groups.create(input)),
            rename: os
                .input(type<Input<typeof groups.rename>>())
                .handler(async ({ input }) => groups.rename(input)),
            setCollapsed: os
                .input(type<Input<typeof groups.setCollapsed>>())
                .handler(async ({ input }) => groups.setCollapsed(input)),
            move: os
                .input(type<Input<typeof groups.move>>())
                .handler(async ({ input }) => groups.move(input)),
            delete: os
                .input(type<Input<typeof groups.delete>>())
                .handler(async ({ input }) => groups.delete(input))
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
        snapshots: {
            create: os
                .input(type<Input<typeof snapshots.create>>())
                .handler(async ({ input }) => snapshots.create(input))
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
                .handler(async ({ input }) => sources.read(input)),
            imported: os
                .input(type<Input<typeof sources.imported>>())
                .handler(async ({ input }) => sources.imported(input)),
            outdated: os
                .input(type<Input<typeof sources.outdated>>())
                .handler(async ({ input }) => sources.outdated(input)),
            input: os
                .input(type<Input<typeof sources.input>>())
                .handler(async ({ input }) => sources.input(input)),
            readAgain: os
                .input(type<Input<typeof sources.readAgain>>())
                .handler(async ({ input }) => sources.readAgain(input)),
            rename: os
                .input(type<Input<typeof sources.rename>>())
                .handler(async ({ input }) => sources.rename(input)),
            move: os
                .input(type<Input<typeof sources.move>>())
                .handler(async ({ input }) => sources.move(input)),
            moveToProject: os
                .input(type<Input<typeof sources.moveToProject>>())
                .handler(async ({ input }) => sources.moveToProject(input)),
            delete: os
                .input(type<Input<typeof sources.delete>>())
                .handler(async ({ input }) => sources.delete(input)),
            untouchedWords: os
                .input(type<Input<typeof sources.untouchedWords>>())
                .handler(async ({ input }) => sources.untouchedWords(input))
        },
        words: {
            get: os
                .input(type<Input<typeof words.get>>())
                .handler(async ({ input }) => words.get(input)),
            list: os
                .input(type<Input<typeof words.list>>())
                .handler(async ({ input }) => words.list(input)),
            select: os
                .input(type<Input<typeof words.select>>())
                .handler(async ({ input }) => words.select(input)),
            count: os.handler(async () => words.count()),
            add: os
                .input(type<Input<typeof words.add>>())
                .handler(async ({ input }) => words.add(input)),
            filterValues: os
                .input(type<Input<typeof words.filterValues>>())
                .handler(async ({ input }) => words.filterValues(input)),
            exportCsv: os
                .input(type<Input<typeof words.exportCsv>>())
                .handler(async ({ input }) => words.exportCsv(input)),
            knownIn: os
                .input(type<Input<typeof words.knownIn>>())
                .handler(async ({ input }) => words.knownIn(input)),
            setKnown: os
                .input(type<Input<typeof words.setKnown>>())
                .handler(async ({ input }) => words.setKnown(input)),
            edit: os
                .input(type<Input<typeof words.edit>>())
                .handler(async ({ input }) => words.edit(input)),
            make: os
                .input(type<Input<typeof words.make>>())
                .handler(async ({ input }) => words.make(input)),
            userWords: os.handler(async () => words.userWords()),
            delete: os
                .input(type<Input<typeof words.delete>>())
                .handler(async ({ input }) => words.delete(input)),
            deletedLeft: os.handler(async () => words.deletedLeft())
        }
    };
}

export type StorageRouterClient = RouterClient<ReturnType<typeof createStorageRouter>>;
