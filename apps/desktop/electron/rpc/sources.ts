import { addSource } from '../add-source';
import { os } from './base';

export const sources = {
    list: os.sources.list.handler(({ context, input }) =>
        context.stores(context.actionId).sources.list(input.projectId)
    ),
    create: os.sources.create.handler(async ({ context, input: { projectId, title, text } }) =>
        addSource(context, { projectId, title, input: { content: text } })
    )
};
