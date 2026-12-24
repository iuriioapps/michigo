import { readSourceFile } from '@michigo/source';

import { addSource } from '../add-source';
import { os } from './base';

export const sources = {
    list: os.sources.list.handler(({ context, input }) =>
        context.stores(context.actionId).sources.list(input.projectId)
    ),
    read: os.sources.read.handler(({ context, input }) =>
        context.stores(context.actionId).sources.read(input.id)
    ),
    create: os.sources.create.handler(async ({ context, input: { projectId, title, text } }) =>
        addSource(context, { projectId, title, input: { content: text } })
    ),
    addFile: os.sources.addFile.handler(async ({ context, input: { projectId, path } }) =>
        addSource(context, { projectId, ...(await readSourceFile(path)) })
    )
};
