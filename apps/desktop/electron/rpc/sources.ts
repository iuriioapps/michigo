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
    create: os.sources.create.handler(async ({ context, input: { text, ...source } }) =>
        addSource(context, { ...source, input: { content: text } })
    ),
    addFile: os.sources.addFile.handler(async ({ context, input: { path, ...place } }) =>
        addSource(context, { ...place, ...(await readSourceFile(path)) })
    ),
    rename: os.sources.rename.handler(({ context, input }) =>
        context.stores(context.actionId).sources.rename(input)
    ),
    move: os.sources.move.handler(({ context, input }) =>
        context.stores(context.actionId).sources.move(input)
    ),
    moveToProject: os.sources.moveToProject.handler(({ context, input }) =>
        context.stores(context.actionId).sources.moveToProject(input)
    ),
    delete: os.sources.delete.handler(({ context, input }) =>
        context.stores(context.actionId).sources.delete(input)
    ),
    untouchedWords: os.sources.untouchedWords.handler(({ context, input }) =>
        context.stores(context.actionId).sources.untouchedWords(input.id)
    )
};
