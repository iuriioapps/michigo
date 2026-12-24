import { os } from './base';

export const groups = {
    list: os.groups.list.handler(({ context, input }) =>
        context.stores(context.actionId).groups.list(input.projectId)
    ),
    create: os.groups.create.handler(({ context, input }) =>
        context.stores(context.actionId).groups.create(input)
    ),
    rename: os.groups.rename.handler(({ context, input }) =>
        context.stores(context.actionId).groups.rename(input)
    ),
    setCollapsed: os.groups.setCollapsed.handler(({ context, input }) =>
        context.stores(context.actionId).groups.setCollapsed(input)
    ),
    move: os.groups.move.handler(({ context, input }) =>
        context.stores(context.actionId).groups.move(input)
    ),
    delete: os.groups.delete.handler(({ context, input }) =>
        context.stores(context.actionId).groups.delete(input.id)
    )
};
