import { os } from './base';

export const projects = {
    list: os.projects.list.handler(({ context }) =>
        context.stores(context.actionId).projects.list()
    ),
    create: os.projects.create.handler(({ context, input }) =>
        context.stores(context.actionId).projects.create(input)
    ),
    rename: os.projects.rename.handler(({ context, input }) =>
        context.stores(context.actionId).projects.rename(input)
    ),
    delete: os.projects.delete.handler(({ context, input }) =>
        context.stores(context.actionId).projects.delete(input)
    ),
    untouchedWords: os.projects.untouchedWords.handler(({ context, input }) =>
        context.stores(context.actionId).projects.untouchedWords(input.id)
    )
};
